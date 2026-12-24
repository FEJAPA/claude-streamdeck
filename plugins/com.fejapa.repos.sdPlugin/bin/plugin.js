'use strict';
// Open pull and merge requests on GitHub and GitLab keys. A press opens what
// needs the person.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { launch } = require('./lib/system');
const github = require('./github');
const gitlab = require('./gitlab');
const { hubKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.repos.');
const HUB_MS = 2 * 60e3;
const TICK_MS = 10e3;
const FRAME_MS = 200;
const TYPED_MS = 1500; // a server being typed is not asked until it is whole
const FAULT_MS = 10 * 60e3; // unread for this long, the numbers are too old

const hubs = new Map(); // 'github' or a GitLab server -> { data, at, readAt, busy, failed }
let frame = 0;
let typing = null;

// The server of a key; '' when what was typed is not one.
const hostOf = (key) => (key.kind === 'github' ? 'github' : gitlab.hostOf(key.settings.host));

function hubOf(host) {
  if (!hubs.has(host)) hubs.set(host, { data: null, at: 0, readAt: 0, busy: false, failed: false });
  return hubs.get(host);
}

function face(key, now) {
  const host = hostOf(key);
  if (!host) return hubKey(key.kind, { fault: 'host' });
  const { data, failed, readAt } = hubOf(host);
  const old = now - readAt > FAULT_MS;
  return hubKey(key.kind, old && !failed ? null : data, frame, failed && old); // old: read before the key was hidden
}

async function read(kind, host, force = false) {
  const hub = hubOf(host);
  if (hub.busy || (!force && Date.now() - hub.at < HUB_MS)) return;
  hub.busy = true;
  hub.at = Date.now();
  try {
    const got = await (kind === 'github' ? github.read() : gitlab.read(host));
    hub.failed = !got;
    if (got) Object.assign(hub, { data: got, readAt: Date.now() });
    if (got && got.more) {
      got.more.then((weeks) => {
        got.weeks = weeks;
        deck.drawKinds(kind);
      });
    }
  } finally {
    hub.busy = false;
    deck.drawKinds(kind);
  }
}

function tick() {
  if (typing) return;
  for (const key of deck.keys.values()) {
    const host = hostOf(key);
    if (host) read(key.kind, host);
  }
}

function press(context, key) {
  const host = hostOf(key);
  if (!host) {
    deck.report(context, false);
    return;
  }
  const { data } = hubOf(host);
  deck.report(context, launch((data && data.url) || (key.kind === 'github' ? github.HOME : gitlab.homeOf(host))));
  read(key.kind, host, true);
}

deck.run({
  face,
  press,
  appear: tick,
  settings() {
    clearTimeout(typing);
    typing = setTimeout(() => {
      typing = null;
      tick();
    }, TYPED_MS);
  },
});
setInterval(tick, TICK_MS);
setInterval(() => {
  frame += 1;
  deck.drawAll();
}, FRAME_MS);
