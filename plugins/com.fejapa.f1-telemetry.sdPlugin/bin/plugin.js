'use strict';
// F1 25 live, one value per key. The game is listened to, over UDP on this PC,
// only while its keys are shown.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const f1 = require('./f1');
const { f1Key, F1_VIEWS } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.f1-telemetry.');
const FRAME_MS = 100; // the app takes at most ten images a second
const PORT_FRAMES = 50; // how often to look at who has the port

let timer = null;
let frame = 0;

const viewOf = (key) => (F1_VIEWS.includes(key.settings.view) ? key.settings.view : 'gear');

function face(key, now) {
  const view = viewOf(key);
  const wear = view === 'wheels' && !!key.settings.wear;
  return f1Key(view, f1.car, { live: f1.isLive(now, wear ? 'wear' : view), playing: f1.isLive(now), frame, wear });
}

const onFault = (what) => deck.log(`f1: ${what}`);

function sync() {
  const want = deck.keys.size > 0;
  if (want && !timer) {
    timer = setInterval(() => {
      frame += 1;
      if (frame % PORT_FRAMES === 0) f1.start(onFault); // the port may be free by now
      deck.drawAll();
    }, FRAME_MS);
    f1.start(onFault);
  } else if (!want && timer) {
    clearInterval(timer);
    timer = null;
    f1.stop();
  }
}

deck.run({
  face,
  appear: sync,
  disappear: sync,
  press: (context, key) => viewOf(key) === 'wheels' && deck.flip(context, 'wear'), // heat or wear
});
