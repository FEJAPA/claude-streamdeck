'use strict';
// What holds the project together: shared files, manifests and the panels.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const plugins = fs.readdirSync(path.join(root, 'plugins')).map((name) => path.join(root, 'plugins', name));

test('shared files are the same in every plugin', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools', 'sync.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
});

test('every action has a face, a panel and its images', () => {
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
