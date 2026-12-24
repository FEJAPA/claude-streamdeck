'use strict';
// Discord microphone and sound. Each key presses a global shortcut (F13 and
// F14 by default) that has to be set in Discord once. Discord does not report
// its state, so the picture is what our own presses imply.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { isRunning } = require('./lib/system');
const { startKeys, pressFKey } = require('./fkeys');
const { discordKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.discord-keys.');
const FKEY = { mic: 13, som: 14 };
const ANIM_MS = 450;
const FILE = 'discord.json';
const PROGRAMS = ['Discord.exe', 'DiscordPTB.exe', 'DiscordCanary.exe'];

const state = { mute: false, deaf: false, changedAt: 0, timer: null, pending: 0, before: null };
const partOf = (key) => (key.settings.part === 'som' ? 'som' : 'mic');

function face(key, now) {
  const part = partOf(key);
  const off = part === 'som' ? state.deaf : state.mute || state.deaf;
  const t = key.offWas === off ? 1 : Math.min(1, (now - state.changedAt) / ANIM_MS);
  if (t === 1) key.offWas = off;
  return discordKey(part, off, t);
}

function set(mute, deaf) {
  Object.assign(state, { mute, deaf, changedAt: Date.now() });
  deck.save(FILE, JSON.stringify({ mute, deaf }));
  clearInterval(state.timer);
  state.timer = setInterval(() => {
    if (Date.now() - state.changedAt > ANIM_MS) clearInterval(state.timer);
    deck.drawAll();
  }, 60);
  deck.drawAll();
}

// Same rules as Discord: opening the microphone also brings the sound back.
function flip(part) {
  if (part === 'som') set(state.mute, !state.deaf);
  else if (state.deaf) set(false, false);
  else set(!state.mute, false);
}

// null when Windows did not say.
async function isOpen() {
  const found = await Promise.all(PROGRAMS.map(isRunning));
  return found.includes(true) || (found.includes(null) ? null : false);
}

async function press(context, key) {
  const part = partOf(key);
  // Presses in a row share the state from before the first, to go back to.
  if (!state.pending) state.before = { mute: state.mute, deaf: state.deaf };
  state.pending += 1;
  pressFKey(Number(key.settings.fkey) || FKEY[part]);
  flip(part);
  const running = await isOpen();
  state.pending -= 1;
  if (running !== false) return; // null: Windows did not say, and the shortcut was pressed anyway
  deck.log('Discord is not running');
  set(state.before.mute, state.before.deaf);
  deck.send({ event: 'showAlert', context });
}

try {
  const saved = JSON.parse(deck.load(FILE));
  Object.assign(state, { mute: !!saved.mute, deaf: !!saved.deaf });
} catch {
  // never used yet
}
deck.run({
  face,
  press,
  appear: startKeys,
  holds: ['toggle'],
  hold: (context, key) => flip(partOf(key)), // corrects only the picture, for when Discord was changed by hand
});
