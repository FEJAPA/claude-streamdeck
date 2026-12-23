'use strict';
// Copies shared/ into every plugin, so that each .sdPlugin folder works alone.
//   node tools/sync.js          copy
//   node tools/sync.js --check  only say what differs (exit code 1)
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const FILES = { 'deck.js': 'bin/lib', 'draw.js': 'bin/lib', 'system.js': 'bin/lib', 'inspector.html': 'ui', 'inspector.js': 'ui' };
const check = process.argv.includes('--check');
let different = 0;

for (const plugin of fs.readdirSync(path.join(ROOT, 'plugins'))) {
  for (const [name, dir] of Object.entries(FILES)) {
    const from = path.join(ROOT, 'shared', name);
    const to = path.join(ROOT, 'plugins', plugin, dir, name);
    if (fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(from))) continue;
    different += 1;
    console.log(`${check ? 'differs' : 'copied'}: ${path.relative(ROOT, to)}`);
    if (check) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
}
if (!different) console.log('every plugin is up to date');
process.exit(check && different ? 1 : 0);
