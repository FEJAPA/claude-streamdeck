'use strict';
// Friends online and hours played on Steam keys. A press opens the friends or
// turns to the games; without a key of Steam, it opens the window that asks for one.
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createDeck } = require('./lib/deck');
const { launch } = require('./lib/system');
const steam = require('./steam');
const { steamKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.steam.');
const STEAM_MS = 60e3;
const TICK_MS = 5e3;
const FRAME_MS = 200;
const AGAIN_MS = 5e3; // a second press right after the first opens no second window

const news = { data: null, at: 0, busy: false };
let frame = 0;
let askedAt = 0;

const viewOf = ({ settings }) => (settings.view === 'hours' ? 'hours' : 'friends');

async function tick() {
  if (news.busy || !deck.keys.size || (Date.now() - news.at < STEAM_MS && !steam.keyChanged())) return;
  Object.assign(news, { busy: true, at: Date.now() });
  try {
    news.data = await steam.read();
  } catch (e) {
    deck.log(`steam failed: ${e && e.message}`);
  } finally {
    news.busy = false;
    deck.drawAll();
  }
}

// "start" gives the script a console of its own, with a keyboard. It is named
// from its folder, so no path has to survive the quoting of cmd.
function askKey() {
  if (Date.now() - askedAt < AGAIN_MS) return Promise.resolve(true);
  askedAt = Date.now();
  const child = spawn('cmd.exe', ['/d', '/c', 'start', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'save-key.ps1'], { cwd: __dirname, windowsHide: true, stdio: 'ignore' });
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('spawn', () => resolve(true));
  });
}

function press(context, key) {
  if (news.data && ['key', 'refused'].includes(news.data.fault)) deck.report(context, askKey());
  else if (viewOf(key) === 'friends') deck.report(context, launch('steam://open/friends'));
  else {
    key.page = (key.page || 0) + 1;
    deck.draw(context);
  }
}

deck.run({
  face: (key, now) => steamKey(viewOf(key), news.data, { page: key.page, frame, now }),
  press,
  appear: tick,
});
setInterval(tick, TICK_MS);
setInterval(() => {
  frame += 1;
  deck.drawAll();
}, FRAME_MS);
