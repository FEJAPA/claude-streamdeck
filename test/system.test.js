'use strict';
// shared/system.js with real programs, and what holds for every script.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, after } = require('node:test');
const { createHelper, quoted, run } = require('../shared/system');

const root = path.join(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'streamdeck plugins ç-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
const scripts = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.ps1') && !f.startsWith('.git')).map((f) => path.join(root, f));

test('scripts are ASCII and Windows PowerShell reads them', () => {
  assert.ok(scripts.length >= 6);
  for (const f of scripts) assert.doesNotMatch(fs.readFileSync(f, 'latin1'), /[^\x00-\x7F]/, f);
  const check = '$n = 0; foreach ($f in ($env:FILES -split "\\|")) { $e = $null; [void][Management.Automation.Language.Parser]::ParseFile($f, [ref]$null, [ref]$e); $n += $e.Count }; $n';
  assert.equal(execFileSync('powershell.exe', ['-NoProfile', '-Command', check], { encoding: 'utf8', env: { ...process.env, FILES: scripts.join('|') } }).trim(), '0');
});

test('a helper answers in order, is replaced when it ends or hangs', async () => {
  const file = path.join(temp, 'toy.ps1');
  fs.writeFileSync(file, `$in = [Console]::In
function Say($o) { [Console]::Out.WriteLine((ConvertTo-Json $o -Compress)); [Console]::Out.Flush() }
Say 'ready'
while ($null -ne ($line = $in.ReadLine())) {
  if ($line -eq 'end') { exit }
  if ($line -eq 'hang') { Start-Sleep 60 }
  if ($line -eq 'noise') { [Console]::Out.WriteLine('not json'); continue }
  Say @{ line = $line; pid = $PID }
}`);
  const tell = createHelper(file);
  const [a, b] = await Promise.all([tell('one'), tell('two\nthree')]);
  assert.deepEqual([a.line, b.line, a.pid === b.pid], ['one', 'two three', true]); // one line each, one process
  assert.equal(await tell('noise'), null);
  assert.equal((await tell('after')).pid, a.pid);
  assert.equal(await tell('end'), null);
  const c = await tell('again');
  assert.deepEqual([c.line, c.pid !== a.pid], ['again', true]);
  const hung = tell('hang');
  const behind = tell('behind');
  assert.deepEqual([await hung, await behind], [null, null]);
  assert.equal((await tell('back')).line, 'back');
  await tell('end');
});

test('the scripts of the sound and clip keys answer what only reads', async () => {
  const bin = (name, file) => path.join(root, 'plugins', `com.fejapa.${name}.sdPlugin`, 'bin', file);
  const sound = createHelper(bin('sound-output', 'sound.ps1'));
  const clip = createHelper(bin('nvidia-clip', 'clip.ps1'));
  const [audio, nvidia] = await Promise.all([sound('audio'), clip('nvidia')]);
  assert.ok(typeof audio.now === 'string' && Array.isArray(audio.outputs));
  for (const o of audio.outputs) assert.ok(o.id && typeof o.name === 'string');
  assert.ok(typeof nvidia.installed === 'boolean' && typeof nvidia.shortcut === 'boolean' && Number.isFinite(nvidia.seconds));
});

test('arguments survive the way through PowerShell', async () => {
  const args = ['C:\\pasta\\', 'a "b" c', 'x\\"y', 'plain', 'com espaço'];
  const script = path.join(temp, 'args.js');
  const out = path.join(temp, 'out.json');
  fs.writeFileSync(script, `require('node:fs').writeFileSync(${JSON.stringify(out)}, JSON.stringify(process.argv.slice(2)))`);
  await run('powershell.exe', ['-NoProfile', '-Command', "Start-Process -Wait -WindowStyle Hidden -FilePath $env:SD_FILE -ArgumentList @(ConvertFrom-Json $env:SD_ARGS | ForEach-Object { $_ })"], 20e3, { env: { SD_FILE: process.execPath, SD_ARGS: JSON.stringify([script, ...args].map(quoted)) } });
  assert.deepEqual(JSON.parse(fs.readFileSync(out, 'utf8')), args);
});

test('a variable can be left out for a program', async () => {
  process.env.SD_TEST = 'secret';
  assert.equal(await run(process.execPath, ['-p', 'process.env.SD_TEST'], 5000, { env: { SD_TEST: undefined } }), 'undefined\n');
});
