'use strict';
// What holds the project together: shared files, manifests and the panels.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const plugins = fs.readdirSync(path.join(root, 'plugins')).map((name) => path.join(root, 'plugins', name));

test('shared files are the same in every plugin', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools', 'sync.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});

test('manifests, panels and icons are the ones of the table', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools', 'build-manifests.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});

test('every action has a panel and its images', () => {
  for (const dir of plugins) {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const window = {};
    new Function('window', fs.readFileSync(path.join(dir, 'ui', 'fields.js'), 'utf8'))(window);
    assert.equal(`${manifest.UUID}.sdPlugin`, path.basename(dir));
    for (const file of [manifest.CodePath, manifest.PropertyInspectorPath, `${manifest.Icon}.svg`]) assert.ok(fs.existsSync(path.join(dir, file)), file);
    for (const action of manifest.Actions) {
      const kind = action.UUID.slice(manifest.UUID.length + 1);
      assert.ok(window.FIELDS[kind], action.UUID);
      for (const file of [action.Icon, action.States[0].Image]) assert.ok(fs.existsSync(path.join(dir, `${file}.svg`)), file);
    }
  }
});

// Runs the real installer against a temporary folder, with Stream Deck "closed".
test('the installer copies only the chosen plugins and keeps their data', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'streamdeck-plugins-'));
  const target = path.join(temp, 'Elgato', 'StreamDeck', 'Plugins');
  const install = (args, { answer = '', open = false } = {}) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
    `function Get-Process { ${open ? "'StreamDeck'" : ''} }; function Read-Host { '${answer}' }; & '${path.join(root, 'tools', 'install.ps1').replaceAll("'", "''")}' ${args}`], { encoding: 'utf8', env: { ...process.env, APPDATA: temp } });
  const installed = () => fs.readdirSync(target).map((name) => name.replace(/^com\.fejapa\.|\.sdPlugin$/g, '')).sort();
  const names = plugins.map((dir) => path.basename(dir).replace(/^com\.fejapa\.|\.sdPlugin$/g, ''));
  try {
    assert.match(install('-Plugin steam').stderr, /Pasta de plugins nao encontrada/);
    fs.mkdirSync(target, { recursive: true });
    assert.match(install('-Plugin steam', { open: true }).stderr, /Feche o Stream Deck/);
    assert.match(install('-Plugin nada').stderr, /Nao existe o plugin/);
    install('');
    assert.deepEqual(installed(), []);
    install("-Plugin 'claude-deck,steam'");
    assert.deepEqual(installed(), ['claude-deck', 'steam']);
    const data = path.join(target, 'com.fejapa.steam.sdPlugin', 'data');
    fs.mkdirSync(data, { recursive: true });
    fs.writeFileSync(path.join(data, 'x'), 'mine');
    install('', { answer: `${names.indexOf('steam') + 1}, pc-monitor` });
    assert.deepEqual(installed(), ['claude-deck', 'pc-monitor', 'steam']);
    assert.equal(fs.readFileSync(path.join(data, 'x'), 'utf8'), 'mine');
    install('-Plugin tudo');
    assert.deepEqual(installed(), names);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
