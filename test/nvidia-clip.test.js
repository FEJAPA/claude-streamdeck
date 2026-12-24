'use strict';
// The NVIDIA clip key: no shortcut is pressed, and the clips are made-up files.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { temp, start, sleep } = require('../tools/harness');

// Nothing without a value, and no text wider than the key or below it.
const wide = (c) => (/[MW@%]/.test(c) ? 0.98 : /[A-ZÀ-Ý&mw]/.test(c) ? 0.74 : 0.53);
function checkFace(svg) {
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|null|\[object/);
  for (const [, x, y, size, str] of svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-size="([\d.]+)"[^>]*>([^<]*)</g)) {
    const half = ([...str.replace(/&\w+;/g, '&')].reduce((w, c) => w + wide(c), 0) * size) / 2;
    assert.ok(+x - half >= 0 && +x + half <= 144 && +y <= 140, `does not fit: ${str} at ${size}`);
    assert.ok(size >= 9, `too small: ${str} at ${size}`);
  }
}

test('nvidia-clip', async (t) => {
  const dir = path.join(temp, 'clips');
  fs.mkdirSync(path.join(dir, 'Jogo'), { recursive: true });
  const put = (name, content = 'x') => fs.writeFileSync(path.join(dir, 'Jogo', name), content);
  put('old.DVR.mp4');
  const ready = { installed: true, shortcut: true, dir, seconds: 300 };
  let nvidia = ready;
  let ok = true;
  let mute = '';
  const asked = [];
  const deck = await start('nvidia-clip', (own) => {
    own('lib/system.js').createHelper = (script) => {
      assert.match(script, /clip\.ps1$/);
      return async (line) => {
        asked.push(line);
        await sleep(5);
        return line === mute ? null : line === 'nvidia' ? nvidia : { ok };
      };
    };
  });
  const count = (line) => asked.filter((l) => l === line).length;
  const rest = () => sleep(4100);
  deck.appear('clip', 'c');
  await sleep(40);

  await t.test('says how much a clip holds', () => assert.match(deck.face('c'), /CLIPE[^]*últimos 5 min/));

  await t.test('saves, and says so once the file stops growing', async () => {
    await deck.tap('c');
    assert.match(deck.face('c'), /SALVANDO/);
    assert.equal(count('clip'), 1);
    await deck.tap('c'); // one at a time
    assert.equal(count('clip'), 1);
    const n = deck.faces('c').length;
    for (let i = 1; i < 5; i++) {
      put('new.DVR.mp4', 'x'.repeat(i));
      await sleep(400);
    }
    assert.match(deck.face('c'), /SALVANDO/);
    assert.ok(deck.faces('c').length > n + 3); // it moves meanwhile
    await sleep(1900);
    assert.match(deck.face('c'), /SALVO[^]*Jogo/);
    await rest();
    assert.match(deck.face('c'), /CLIPE/);
  });

  await t.test('holding turns the replay, and saves nothing', async () => {
    await deck.tap('c', 800);
    assert.deepEqual([count('replay'), count('clip')], [1, 1]);
    assert.match(deck.face('c'), /REPLAY[^]*atalho enviado/);
    await rest();
  });

  await t.test('says what is missing, and presses nothing', async () => {
    const pressed = count('clip') + count('replay');
    for (const [got, re] of [[{ ...ready, dir: '' }, /SEM PASTA/], [{ ...ready, shortcut: false }, /SEM ATALHO[^]*defina no NVIDIA App/], [{ installed: false, shortcut: true, dir, seconds: 0 }, /SEM NVIDIA[^]*instale o NVIDIA App/]]) {
      nvidia = got;
      await deck.tap('c');
      assert.match(deck.face('c'), re);
      await rest();
      if (got.dir) assert.match(deck.face('c'), re); // it stays there
    }
    await deck.tap('c', 800);
    assert.match(deck.face('c'), /SEM NVIDIA/);
    assert.equal(count('clip') + count('replay'), pressed);
    nvidia = ready;
    ok = false;
    await rest();
    await deck.tap('c', 800);
    assert.match(deck.face('c'), /SEM ATALHO/);
    ok = true;
    mute = 'nvidia';
    await rest();
    await deck.tap('c');
    assert.match(deck.face('c'), /SEM RESPOSTA/);
    mute = '';
    await rest();
    assert.match(deck.face('c'), /CLIPE/);
  });

  await t.test('stops looking for the file when hidden', async () => {
    await deck.tap('c');
    deck.emit('willDisappear', 'c');
    await sleep(600);
    const [sent, n] = [deck.sent.length, asked.length];
    const { readdir } = require('node:fs/promises');
    let looks = 0;
    require('node:fs/promises').readdir = (...args) => (looks++, readdir(...args));
    await sleep(1200);
    require('node:fs/promises').readdir = readdir;
    assert.deepEqual([deck.sent.length, asked.length, looks], [sent, n, 0]);
    nvidia = { ...ready, seconds: 9e9 }; // an absurd length is cut
    deck.appear('clip', 'c');
    await sleep(40);
    assert.match(deck.face('c'), /CLIPE[^]*últimos 20 min/);
  });

  await t.test('which files are clips', async () => {
    const { clips, newClip } = require(`${deck.root}/bin/clips.js`);
    const before = new Set(await clips(dir));
    const at = Date.now() - 2000;
    put('recording.mp4');
    put('empty.DVR.mp4', '');
    assert.equal(await newClip(dir, before, at), null);
    put('empty.DVR.mp4');
    assert.equal((await newClip(dir, before, at)).game, 'Jogo');
    assert.deepEqual(await clips(path.join(temp, 'nothing')), []);
  });

  await t.test('every drawing holds its text', () => {
    const { clipKey } = require(`${deck.root}/bin/faces.js`);
    for (const state of ['', 'busy', 'ok', 'fail', 'lost', 'nowhere', 'none', 'unsure', 'toggle', 'note']) for (const foot of ['o replay está ligado?', 'instale o NVIDIA App', 'WWWWWWWW: um jogo de nome bem comprido & <tal>', '']) checkFace(clipKey(state, foot, 7));
    for (const m of deck.sent) if (m.event === 'setImage') checkFace(decodeURIComponent(m.payload.image));
  });
});
