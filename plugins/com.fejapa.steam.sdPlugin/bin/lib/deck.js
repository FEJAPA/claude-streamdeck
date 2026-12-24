'use strict';
// What every plugin here shares: the connection to the Stream Deck app, the
// keys on screen, drawing, the log and small saved states. Talks only to the
// app, over its local WebSocket.
const fs = require('node:fs');
const path = require('node:path');
const { dataUri } = require('./draw');

const HOLD_MS = 700;
const LOG_MAX = 1e6;
const LOG_REPEAT_MS = 10 * 60e3;

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

// root: the .sdPlugin folder. prefix: the plugin's UUID and a dot.
function createDeck(root, prefix) {
  const keys = new Map(); // context -> { kind, settings, at, last }
  const logged = new Map(); // first line of a message -> when it was last written
  const logFile = path.join(root, 'logs', 'plugin.log');
  let on = {};
  let ws;

  function log(msg) {
    const now = Date.now();
    const what = String(msg).split('\n')[0];
    if (now - (logged.get(what) || 0) < LOG_REPEAT_MS) return;
    if (logged.size > 200) logged.clear();
    logged.set(what, now);
    try {
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      if (fs.existsSync(logFile) && fs.statSync(logFile).size > LOG_MAX) fs.renameSync(logFile, `${logFile}.old`);
      fs.appendFileSync(logFile, `${new Date().toISOString()} ${msg}\n`);
    } catch {
      // logging must never take the plugin down
    }
  }

  // Small states that outlive a restart. Written at once, so the last one wins.
  function save(name, text) {
    try {
      fs.mkdirSync(path.join(root, 'data'), { recursive: true });
      fs.writeFileSync(path.join(root, 'data', name), text);
    } catch (e) {
      log(`${name} not saved: ${e}`);
    }
  }

  function load(name) {
    try {
      return fs.readFileSync(path.join(root, 'data', name), 'utf8').trim();
    } catch {
      return ''; // never saved yet
    }
  }

  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  function draw(context) {
    const key = keys.get(context);
    if (!key) return;
    try {
      const face = on.face(key, Date.now(), context);
      if (!face || face === key.last) return;
      key.last = face;
      send({ event: 'setImage', context, payload: { image: face.startsWith('data:') ? face : dataUri(face), target: 0 } });
    } catch (e) {
      // One bad key must not stop the others.
      log(`draw ${key.kind} failed: ${e && e.stack ? e.stack : e}`);
    }
  }

  const hasKind = (...kinds) => [...keys.values()].some((k) => kinds.includes(k.kind));
  function drawKinds(...kinds) {
    for (const [context, k] of keys) if (kinds.includes(k.kind)) draw(context);
  }
  function drawAll() {
    for (const context of keys.keys()) draw(context);
  }

  // A press flips one setting of the key, which Stream Deck keeps.
  function flip(context, name) {
    const key = keys.get(context);
    key.settings = { ...key.settings, [name]: !key.settings[name] };
    send({ event: 'setSettings', context, payload: key.settings });
    draw(context);
  }

  // Shows the tick or the alert sign when a promise of true or false settles.
  async function report(context, job) {
    let ok = false;
    try {
      ok = !!(await job);
    } catch (e) {
      log(`press failed: ${e}`);
    }
    send({ event: ok ? 'showOk' : 'showAlert', context });
    return ok;
  }

  function onMessage({ event, action, context, payload }) {
    const key = keys.get(context);
    if (event === 'willAppear') {
      const fresh = { kind: String(action).slice(prefix.length), settings: (payload && payload.settings) || {}, at: (payload && payload.coordinates) || { row: 0, column: 0 }, last: null };
      keys.set(context, fresh);
      draw(context);
      if (on.appear) on.appear(context, fresh);
    } else if (!key) {
      // not one of the visible keys
    } else if (event === 'willDisappear') {
      clearTimeout(key.holdTimer);
      keys.delete(context);
      if (on.disappear) on.disappear(context, key);
    } else if (event === 'didReceiveSettings') {
      key.settings = (payload && payload.settings) || {};
      if (on.settings) on.settings(context, key);
      draw(context);
    } else if (event === 'keyDown') {
      clearTimeout(key.holdTimer);
      if (on.down) on.down(context, key);
      if (!(on.holds || []).includes(key.kind)) on.press(context, key);
      else {
        key.holdTimer = setTimeout(() => {
          key.holdTimer = null;
          on.hold(context, key);
        }, HOLD_MS);
      }
    } else if (event === 'keyUp' && key.holdTimer) {
      clearTimeout(key.holdTimer);
      key.holdTimer = null;
      on.press(context, key);
    }
  }

  // handlers: face(key, now, context) -> svg or data URI; press(context, key);
  // optional: appear, disappear, settings, down, and hold for the kinds in holds.
  function run(handlers) {
    on = handlers;
    const port = arg('-port');
    const uuid = arg('-pluginUUID');
    const registerEvent = arg('-registerEvent');
    if (!port || !uuid || !registerEvent) {
      console.error('This is a Stream Deck plugin; the Stream Deck app starts it.');
      process.exit(1);
    }
    process.on('uncaughtException', (e) => log(`uncaught: ${e && e.stack ? e.stack : e}`));
    process.on('unhandledRejection', (e) => log(`unhandled: ${e && e.stack ? e.stack : e}`));
    ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.addEventListener('open', () => {
      send({ event: registerEvent, uuid });
      log(`connected, node ${process.version}`);
    });
    ws.addEventListener('message', (ev) => {
      try {
        onMessage(JSON.parse(String(ev.data)));
      } catch (e) {
        log(`bad message: ${e}`);
      }
    });
    // Stream Deck restarts the plugin when it exits.
    ws.addEventListener('close', () => process.exit(0));
    ws.addEventListener('error', () => process.exit(1));
  }

  return { root, keys, log, save, load, send, draw, drawKinds, drawAll, hasKind, flip, report, run };
}

module.exports = { createDeck };
