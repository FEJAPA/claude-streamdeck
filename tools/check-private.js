'use strict';
// Looks for personal data before publishing: user folders, e-mail addresses,
// keys, and whatever words are given.   node tools/check-private.js [word ...]
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const ROOT = path.join(__dirname, '..');
const words = [os.userInfo().username, os.hostname(), ...process.argv.slice(2)].filter((w) => w.length > 2);
const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RULES = [
  ['user folder', /[A-Za-z]:[\\/]+Users[\\/]+(?!\.\.\.)[\w.-]+/],
  ['drive path', /\b[D-Z]:[\\/]{1,2}[\w ]{2,}/],
  ['e-mail', /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
  ['key', /\b(sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|glpat-[\w.-]{16,})/],
  ['key of 32 letters and digits', /(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])/i],
];
if (words.length) RULES.push(['private word', new RegExp(`(?<![\\w])(${words.map(escape).join('|')})(?![\\w])`, 'i')]);
let found = 0;

for (const entry of fs.readdirSync(ROOT, { recursive: true, withFileTypes: true })) {
  const file = path.join(entry.parentPath, entry.name);
  const rel = path.relative(ROOT, file);
  if (!entry.isFile() || /^\.git[\\/]/.test(rel)) continue;
  if (/[\\/](data|logs)[\\/]/.test(rel)) {
    found += 1;
    console.log(`${rel}: saved state or log, do not publish`);
    continue;
  }
  if (/\.(gif|png|jpe?g)$/i.test(rel)) continue;
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const [what, re] of RULES) {
      const m = re.exec(line);
      if (!m) continue;
      found += 1;
      console.log(`${rel}:${i + 1}: ${what}: ${m[0]}`);
    }
  });
}
console.log(found ? `${found} to look at` : 'nothing personal found');
process.exit(found ? 1 : 0);
