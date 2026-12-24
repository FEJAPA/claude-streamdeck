'use strict';
// The sound output in use; a press goes to another one, for programs, music
// and calls alike.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { createHelper } = require('./lib/system');
const { withTitles, plan } = require('./outputs');
const { outputKey, iconFor } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.sound-output.');
const tell = createHelper(path.join(__dirname, 'sound.ps1'));
const LOOK_MS = 3e3;
const OLD_MS = 10e3;
const NOTE_MS = 4e3; // how long a key shows what came of a press

const sound = { now: '', outputs: [], at: 0, missed: false, reading: false, pressed: '' }; // pressed: the key at work

const nameOf = (o) => o.label || o.title;
// The short name rules; without one, what Windows calls the output counts too.
const iconOf = (o) => (/caixa/i.test(o.label) ? 'speaker' : iconFor(`${o.label || ''} ${o.title} ${(o.out || o).name || ''} ${(o.out || o).kind || ''}`));

function face(key, now, context) {
  // What was read long ago is not shown as if it were so now.
  if (now - sound.at > OLD_MS) return outputKey('speaker', 'SOM', key.note || (sound.missed ? 'sem resposta' : '...'), key.note ? 'fail' : 'busy');
  const { using, next } = plan(sound.outputs, sound.now, key.settings);
  const foot = key.note || (!next ? (sound.outputs.length ? 'única ligada' : 'nada ligado') : next.id ? `toque: ${nameOf(next)}` : `sem ${nameOf(next)}`);
  const state = key.note ? 'fail' : sound.pressed === context ? 'busy' : '';
  return using ? outputKey(iconOf(using), nameOf(using), foot, state) : outputKey('speaker', sound.now ? 'outra saída' : 'sem saída', foot, state);
}

// false when Windows did not say.
function take(got) {
  const ok = !!got && Array.isArray(got.outputs);
  sound.missed = !ok;
  if (ok) Object.assign(sound, { now: got.now || '', outputs: withTitles(got.outputs), at: Date.now() });
  deck.drawAll();
  return ok;
}

async function tick() {
  if (sound.reading || sound.pressed || !deck.keys.size) return;
  sound.reading = true;
  try {
    take(await tell('audio'));
  } finally {
    sound.reading = false;
  }
}

function note(context, key, str) {
  clearTimeout(key.noteTimer);
  key.note = str;
  if (!str) return;
  key.noteTimer = setTimeout(() => {
    key.note = '';
    deck.draw(context);
  }, NOTE_MS);
  deck.send({ event: 'showAlert', context });
}

// Resolves to what went wrong, or ''.
async function change(settings) {
  // Read first: a headset may have come or gone since the last look.
  if (!take(await tell('audio'))) return 'sem resposta';
  const { next } = plan(sound.outputs, sound.now, settings);
  if (!next) return 'não há outra';
  if (!next.id) return `não achei ${nameOf(next)}`;
  if (!take(await tell(`out ${next.id}`))) return 'não confirmei';
  return sound.now === next.id ? '' : 'não trocou';
}

async function press(context, key) {
  if (sound.pressed) return;
  sound.pressed = context;
  deck.draw(context);
  try {
    note(context, key, await change(key.settings));
  } finally {
    sound.pressed = '';
    deck.drawAll();
  }
}

deck.run({ face, press, appear: tick });
setInterval(tick, LOOK_MS);
