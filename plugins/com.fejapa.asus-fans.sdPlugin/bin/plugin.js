'use strict';
// Fan Xpert modes of ASUS Armoury Crate, picked by fan.ps1.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { run } = require('./lib/system');
const { fanKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.asus-fans.');
const MODES = ['silent', 'standard', 'turbo', 'full'];
const FILE = 'fan-mode.txt';

// The last mode a key applied. Armoury Crate goes on adjusting the curves, so
// the mode cannot be read back; a change made there is not seen here.
let now = deck.load(FILE);
let busy = '';
let failed = '';

const modeOf = (key) => (MODES.includes(key.settings.mode) ? key.settings.mode : 'standard');

async function press(context, key) {
  const mode = modeOf(key);
  if (busy) return;
  busy = mode;
  failed = '';
  deck.drawAll();
  const out = await run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'fan.ps1'), '-Mode', mode], 75e3);
  busy = '';
  if (out && out.includes('OK')) {
    now = mode;
    deck.save(FILE, mode);
  } else {
    failed = mode;
    deck.log(`fan ${mode} failed: ${String(out).trim()}`);
    setTimeout(() => {
      failed = '';
      deck.drawAll();
    }, 4000);
  }
  deck.drawAll();
}

deck.run({
  face(key) {
    const mode = modeOf(key);
    return fanKey(mode, busy === mode ? 'busy' : failed === mode ? 'fail' : now === mode ? 'on' : '');
  },
  press,
});
