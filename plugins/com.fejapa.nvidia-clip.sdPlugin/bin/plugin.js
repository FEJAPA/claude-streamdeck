'use strict';
// Saves the last minutes of the game with NVIDIA's Instant Replay; holding the
// key turns the replay on or off. Presses the shortcuts set in the NVIDIA app.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { createHelper } = require('./lib/system');
const { clips, newClip } = require('./clips');
const { clipKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.nvidia-clip.');
const tell = createHelper(path.join(__dirname, 'clip.ps1'));
const WAIT_MS = 20e3; // and a tenth of the clip's length, which takes a while to be written
const LOOK_MS = 500;
const MAX_S = 1200; // the longest NVIDIA keeps
const NOTE_MS = 4e3; // how long a key shows what came of a press
const FRAME_MS = 200;

const clip = { state: '', foot: '', seconds: 0, lack: null, timer: null }; // lack: what is missing to save, [state, foot]
let turning = null;
let frame = 0;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isBusy = () => clip.state === 'busy' || clip.state === 'toggle';

function face() {
  if (clip.state) return clipKey(clip.state, clip.foot, frame);
  if (clip.lack) return clipKey(...clip.lack);
  const [min, sec] = [Math.floor(clip.seconds / 60), clip.seconds % 60];
  return clipKey('', min ? `últimos ${min}${sec ? `min${sec}` : ' min'}` : sec ? `últimos ${sec} s` : 'do jogo');
}

// The arrow turns only while a press is being carried out on a shown key.
function sync() {
  const want = isBusy() && deck.keys.size > 0;
  if (want && !turning) {
    turning = setInterval(() => {
      frame += 1;
      deck.drawAll();
    }, FRAME_MS);
  } else if (!want && turning) {
    clearInterval(turning);
    turning = null;
  }
}

function set(state, foot = '', back = 0) {
  clearTimeout(clip.timer);
  Object.assign(clip, { state, foot });
  if (back) clip.timer = setTimeout(() => set(''), back);
  sync();
  deck.drawAll();
}

async function read() {
  const got = await tell('nvidia');
  if (got) {
    clip.seconds = Math.min(MAX_S, Math.max(0, Math.round(Number(got.seconds))) || 0);
    clip.lack = !got.installed ? ['none', 'instale o NVIDIA App'] : !got.shortcut ? ['fail', 'defina no NVIDIA App'] : null;
  }
  deck.drawAll();
  return got;
}

// NVIDIA does not say whether it saved, so a file that was not there before is
// looked for, and is taken for saved once it stops growing.
async function save() {
  if (isBusy()) return;
  set('busy', 'aguarde');
  const where = await read();
  if (!where) return set('lost', 'tente de novo', NOTE_MS);
  if (clip.lack) return set(...clip.lack, NOTE_MS);
  if (!where.dir) return set('nowhere', 'abra o NVIDIA App', NOTE_MS);
  const before = await clips(where.dir);
  const at = Date.now() - 2000; // file times may lag a little
  const sent = await tell('clip');
  if (sent && !sent.ok) return set('fail', 'defina no NVIDIA App', NOTE_MS);
  const until = Date.now() + WAIT_MS + clip.seconds * 100;
  let last = null;
  let same = 0;
  while (before && Date.now() < until) {
    await pause(LOOK_MS);
    if (!deck.keys.size) return set(''); // nobody is looking
    const found = await newClip(where.dir, new Set(before), at);
    same = found && last && found.file === last.file && found.size === last.size ? same + 1 : 0;
    if (same === 2) return set('ok', found.game, NOTE_MS);
    last = found;
  }
  set('unsure', 'o replay está ligado?', NOTE_MS * 2);
}

// Whether the replay is on cannot be read; NVIDIA shows it on the screen.
async function toggle() {
  if (isBusy()) return;
  set('toggle', 'aguarde');
  const where = await read();
  if (where && !where.installed) return set(...clip.lack, NOTE_MS);
  const sent = where && (await tell('replay'));
  if (!sent) set('lost', 'tente de novo', NOTE_MS);
  else if (sent.ok) set('note', 'atalho enviado', NOTE_MS);
  else set('fail', 'defina no NVIDIA App', NOTE_MS);
}

deck.run({
  face,
  press: save,
  holds: ['clip'],
  hold: toggle,
  appear() {
    sync();
    read();
  },
  disappear: sync,
});
