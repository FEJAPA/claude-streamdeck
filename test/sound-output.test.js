'use strict';
// The sound output key, with made-up outputs: nothing is really switched.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { start, sleep } = require('../tools/harness');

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

const out = (id, name, kind = 'Alto-falantes', calls = false) => ({ id, name, kind, calls });
const BOX = out('box', 'Acme Soundbar 2');
const PHONE = out('phone', 'Zeta Z-100', 'Fones de ouvido');
const CALLS = out('calls', 'Zeta Z-100 Hands-Free', 'Headset', true);
const TV = out('tv', 'Generic High Definition Audio Device', 'TV da sala');
const SCREEN = out('screen', 'Generic High Definition Audio Device', 'Monitor');

test('sound-output', async (t) => {
  let now = 'box';
  let outputs = [BOX, PHONE, CALLS];
  let mute = '';
  let stuck = false;
  const asked = [];
  const deck = await start('sound-output', (own) => {
    own('lib/system.js').createHelper = (script) => {
      assert.match(script, /sound\.ps1$/);
      return async (line) => {
        asked.push(line);
        await sleep(5);
        if (mute && line.startsWith(mute)) return null;
        const id = line.startsWith('out ') ? line.slice(4) : '';
        if (!stuck && outputs.some((o) => o.id === id)) now = id;
        return { now, outputs };
      };
    };
  });
  const switches = () => asked.filter((l) => l.startsWith('out ')).length;
  const show = async (context, settings) => {
    deck.appear('output', context, settings);
    await sleep(40);
  };
  const { withTitles, plan } = require(`${deck.root}/bin/outputs.js`);
  const planOf = (list, id, settings = {}) => plan(withTitles(list), id, settings);
  const { iconFor } = require(`${deck.root}/bin/faces.js`);
  const HEADPHONES = /x="28" y="62"/;

  await t.test('with nothing filled in, goes round the outputs, never the one for calls', async () => {
    await show('all');
    assert.match(deck.face('all'), /Acme Soundbar[^]*toque: Zeta Z-100/);
    assert.doesNotMatch(deck.face('all'), HEADPHONES);
    await deck.tap('all');
    assert.equal(now, 'phone');
    assert.match(deck.face('all'), /Zeta Z-100[^]*toque: Acme/);
    assert.match(deck.face('all'), HEADPHONES);
    await deck.tap('all');
    assert.equal(now, 'box');
  });

  const two = { first: '  acme SOUNDBAR 2 ', firstLabel: 'CAIXA', second: 'zeta z-100', secondLabel: 'FONE' };
  await t.test('goes between the two chosen, by their short names', async () => {
    outputs = [TV, BOX, PHONE, CALLS];
    await show('two', two);
    assert.match(deck.face('two'), />CAIXA<[^]*toque: FONE/);
    await deck.tap('two');
    assert.equal(now, 'phone');
    assert.match(deck.face('two'), />FONE<[^]*toque: CAIXA/);
    assert.match(deck.face('all'), /Zeta Z-100/); // the other key has its own settings
    await deck.tap('two');
    assert.equal(now, 'box');
  });

  await t.test('says what went wrong, and changes nothing', async () => {
    const fails = async (re) => {
      const n = deck.count('showAlert', 'two');
      await deck.tap('two');
      assert.match(deck.face('two'), re);
      assert.equal(deck.count('showAlert', 'two'), n + 1);
      assert.equal(now, 'box');
      assert.doesNotMatch(deck.face('all'), re); // told only on the key pressed
    };
    outputs = [BOX, CALLS];
    const n = switches();
    await fails(/não achei FONE/);
    outputs = [BOX, PHONE];
    mute = 'audio';
    await fails(/sem resposta/);
    assert.equal(switches(), n);
    mute = 'out';
    await fails(/não confirmei/);
    mute = '';
    stuck = true;
    await fails(/não trocou/);
    stuck = false;
    await deck.tap('two');
    assert.equal(now, 'phone');
    assert.match(deck.face('two'), />FONE<[^]*toque: CAIXA/); // the note is gone
  });

  await t.test('two quick presses make one change', async () => {
    const n = switches();
    deck.emit('keyDown', 'two');
    deck.emit('keyDown', 'all');
    await sleep(60);
    assert.equal(switches(), n + 1);
  });

  await t.test('sees a change made in Windows, and rests while hidden', async () => {
    now = 'phone';
    await sleep(3200);
    assert.match(deck.face('two'), />FONE</);
    for (const c of ['all', 'two']) deck.emit('willDisappear', c);
    const [sent, n] = [deck.sent.length, asked.length];
    await sleep(3200);
    assert.deepEqual([deck.sent.length, asked.length], [sent, n]);
  });

  await t.test('names', () => {
    const ids = (list, id, settings) => {
      const { using, next } = planOf(list, id, settings);
      return [using && using.id, next && next.id];
    };
    // The whole name before the beginning of one, whatever the order.
    const PRO = out('pro', 'Zeta Z-100 Pro');
    assert.deepEqual(ids([PRO, PHONE], 'pro', { first: 'Zeta Z-100', second: 'zeta z-100 pro' }), ['pro', 'phone']);
    assert.deepEqual(ids([PRO, BOX], 'box', { first: 'Zeta Z-100', second: 'Zeta Z-100 Pro' }), ['box', 'pro']);
    assert.deepEqual(ids([BOX, PRO], 'box', { first: 'Acme', second: 'Zeta Z-100' }), ['box', 'pro']);
    // As written in the Windows settings; cut on the key; moved to another port.
    assert.deepEqual(ids([BOX, PHONE], 'box', { first: 'Alto-falantes (Acme Soundbar 2)', second: 'Zeta Z…' }), ['box', 'phone']);
    assert.deepEqual(ids([out('box', '2- Acme Soundbar 2'), PHONE], 'phone', two), ['phone', 'box']);
    // In call mode the headset is still the headset; it is picked only by name.
    assert.equal(planOf([BOX, CALLS], 'calls', two).using.label, 'FONE');
    assert.deepEqual(ids([BOX, CALLS], 'calls', two)[1], 'box');
    assert.deepEqual(ids([BOX, { ...CALLS, name: 'Zeta Z-100' }], 'box', two)[1], undefined);
    assert.deepEqual(ids([BOX, CALLS], 'box', { ...two, second: 'Zeta Z-100 Hands-Free' })[1], 'calls');
    // Neither of the two in use: the first one that is ready.
    assert.deepEqual(ids([TV, PHONE], 'tv', two)[1], 'phone');
    // Only one filled in: goes to it; from it, on to the next.
    assert.deepEqual(ids([BOX, TV, PHONE], 'box', { second: 'Zeta Z-100' })[1], 'phone');
    assert.deepEqual(ids([BOX, TV, PHONE], 'phone', { second: 'Zeta Z-100' })[1], 'box');
    assert.deepEqual(ids([BOX, TV], 'box', { second: 'Zeta Z-100' })[1], undefined);
    // Outputs with one name are told apart, and all are reached.
    assert.deepEqual(withTitles([TV, SCREEN, BOX]).map((o) => o.title), ['TV da sala', 'Monitor', 'Acme Soundbar 2']);
    assert.deepEqual([ids([TV, SCREEN], 'tv'), ids([TV, SCREEN], 'screen')], [['tv', 'screen'], ['screen', 'tv']]);
    assert.deepEqual([ids([BOX], 'box'), ids([], '')], [['box', null], [null, null]]);
  });

  await t.test('icons', () => {
    for (const name of ['Headphones (X)', 'USB Headset', 'FONE', 'Fones de ouvido', 'Galaxy Buds', 'AirPods']) assert.equal(iconFor(name), 'headphones', name);
    for (const name of ['CAIXA', 'Monitor', 'Microfone USB', 'USB Microphone', '']) assert.equal(iconFor(name), 'speaker', name);
  });

  await t.test('long, odd and missing names are legible', async () => {
    const LONG = out('long', 'Dispositivo de Audio de Alta Definicao WWWWWWWWWWWWWWWWWWWWWWW & <filhos>');
    for (const [id, list] of [['long', [LONG, TV]], ['tv', [TV, LONG]], ['x', [out('x', '', '')]], ['gone', [BOX]], ['', []]]) {
      outputs = list;
      now = id;
      for (const settings of [{}, two, { first: LONG.name, firstLabel: 'UM NOME CURTO QUE DE CURTO NADA TEM' }, { first: 3, second: null }]) {
        await show('odd', settings);
        checkFace(deck.face('odd'));
        await deck.tap('odd');
        now = id;
        deck.emit('willDisappear', 'odd');
      }
    }
    for (const m of deck.sent) if (m.event === 'setImage') checkFace(decodeURIComponent(m.payload.image));
    outputs = [];
    now = '';
    await show('none');
    assert.match(deck.face('none'), /sem saída[^]*nada ligado/);
  });
});
