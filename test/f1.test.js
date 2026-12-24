'use strict';
// F1 keys: made-up packets, over a port of their own, never the game's.
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { test } = require('node:test');
const { programs, start, sleep } = require('../tools/harness');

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

const HEADER = 29;
const SIZE = { 1: 0, 2: 57, 3: 0, 6: 60, 7: 55, 10: 46, 11: 0, 16: 10 };
const SIZE_26 = { ...SIZE, 6: 59, 7: 59 };
function packet(id, fill, { format = 2025, me = 0, session = 1n } = {}) {
  const b = Buffer.alloc(1500);
  b.writeUInt16LE(format, 0);
  b[6] = id;
  b.writeBigUInt64LE(session, 7);
  b[27] = me;
  fill(b, HEADER + me * (format === 2026 ? SIZE_26 : SIZE)[id]);
  return b;
}
const session = ({ laps = 57, safety = 0, kind = 15 } = {}) => (b) => {
  b[HEADER + 3] = laps;
  b[HEADER + 6] = kind;
  b[HEADER + 124] = safety;
};
const lap = (o) => (b, at) => {
  b.writeUInt32LE(o.last || 0, at);
  b.writeUInt32LE(o.time || 0, at + 4);
  b.writeUInt16LE((o.front || 0) % 60e3, at + 14);
  b[at + 16] = Math.floor((o.front || 0) / 60e3);
  b.writeUInt16LE((o.leader || 0) % 60e3, at + 17);
  b[at + 19] = Math.floor((o.leader || 0) / 60e3);
  b[at + 32] = o.pos || 1;
  b[at + 33] = o.lap || 1;
  b[at + 34] = o.pit || 0;
  b[at + 37] = o.invalid || 0;
  b[at + 43] = o.grid || 1;
};
const engine = ({ speed = 312, gear = 8, revs = 80, drs = 0 } = {}) => (b, at) => {
  b.writeUInt16LE(speed, at);
  b.writeInt8(gear, at + 15);
  b[at + 18] = drs;
  b[at + 19] = revs;
  [90, 91, 95, 120].forEach((v, i) => { b[at + 30 + i] = v; });
};
const status = ({ fuel = -0.4, compound = 17, age = 9, flag = 0, ers = 2e6, mode = 3 } = {}) => (b, at) => {
  b.writeFloatLE(fuel, at + 13);
  b[at + 26] = compound;
  b[at + 27] = age;
  b.writeInt8(flag, at + 28);
  b.writeFloatLE(ers, at + 37);
  b[at + 41] = mode;
};
const damage = (b, at) => {
  [10, 20.5, 41, 8].forEach((v, i) => b.writeFloatLE(v, at + i * 4));
  b[at + 29] = 30;
};
const event = (code) => (b) => b.write(code, HEADER, 'latin1');

const listen = (port) => new Promise((resolve, reject) => {
  const s = dgram.createSocket('udp4');
  s.once('error', reject);
  s.bind({ port, address: '127.0.0.1', exclusive: true }, () => resolve(s));
});
const shut = (s) => new Promise((resolve) => s.close(resolve));

test('f1-telemetry', async (t) => {
  const s = await listen(0);
  const { port } = s.address();
  await shut(s);
  assert.notEqual(port, 20777);
  let other = '';
  programs.answer = async (file) => {
    if (file === 'netstat.exe') return `  UDP    0.0.0.0:${port}1  *:*  7\r\n${other && `  UDP    0.0.0.0:${port}   *:*   999991\r\n`}`;
    return file === 'tasklist.exe' ? `"${other}","999991","Console","1","1 K"\r\n` : null;
  };
  let f1;
  const deck = await start('f1-telemetry', (own) => {
    f1 = own('f1.js');
    assert.equal(f1.PORT, 20777);
    f1.PORT = port;
  });
  const { f1Key, F1_VIEWS } = require(`${deck.root}/bin/faces.js`);
  const say = async (...packets) => {
    const out = dgram.createSocket('udp4');
    for (const b of packets) await new Promise((r) => out.send(b, port, '127.0.0.1', r));
    await shut(out);
    await sleep(200);
  };

  await t.test('waits for the game', async () => {
    for (const view of F1_VIEWS) deck.appear('data', view, { view });
    deck.appear('data', 'new');
    await sleep(150);
    assert.match(deck.face('new'), /esperando[^]*o jogo/);
    assert.match(deck.face('speed'), /VELOCIDADE[^]*--/);
  });

  await t.test('shows what the game sends, on every view', async () => {
    await say(packet(1, session()), packet(2, lap({ last: 83456, time: 61234, front: 1234, leader: 62500, pos: 3, lap: 12, grid: 5 })), packet(6, engine()), packet(7, status()), packet(10, damage));
    const want = {
      gear: />8</, speed: />312<[^]*km\/h/, pos: />P3<[^]*volta 12\/57/, gap: /\+1\.234[^]*líder \+1:02\.5/, lap: /1:01\.2/, last: /1:23\.456/, tyre: />M<[^]*médio 9v[^]*gasto 41%/,
      wheels: />95°<|>120°</, fuel: /−0,4[^]*vai faltar/, ers: /50%[^]*ultrapassar/, wing: /DRS[^]*FECHADA/, damage: /30%[^]*asa diant\./, flag: /SEM[^]*BANDEIRA/,
    };
    assert.deepEqual(Object.keys(want).sort(), [...F1_VIEWS].sort());
    for (const [view, re] of Object.entries(want)) assert.match(deck.face(view), re, view);
    assert.match(deck.face('new'), />8</);
  });

  await t.test('a press on the wheels turns heat into wear, and only there', async () => {
    await deck.tap('wheels');
    assert.match(deck.face('wheels'), />41%</);
    assert.equal(deck.sent.findLast((m) => m.event === 'setSettings').payload.wear, true);
    await deck.tap('wheels');
    assert.match(deck.face('wheels'), />120°</);
    const n = deck.sent.filter((m) => m.event === 'setSettings').length;
    await deck.tap('speed');
    assert.equal(deck.sent.filter((m) => m.event === 'setSettings').length, n);
  });

  await t.test('flags', async () => {
    await say(packet(7, status({ flag: 3 })));
    assert.match(deck.face('flag'), /AMARELA/);
    await say(packet(7, status()), packet(3, event('RDFL')));
    assert.match(deck.face('flag'), /VERMELHA/);
    await say(packet(3, event('LGOT')), packet(1, session({ safety: 1 })));
    assert.match(deck.face('flag'), /SAFETY[^]*CAR/);
  });

  await t.test('gives the port up to another program, tells it, and takes it back', async () => {
    other = 'SimHub.exe';
    await f1.start();
    await sleep(150);
    for (const view of ['new', 'speed', 'flag']) assert.match(deck.face(view), /porta em uso[^]*SimHub/);
    await shut(await listen(port)); // it is free for the other one
    other = 'F1_25.exe'; // the game itself is no other program
    await f1.start();
    await say(packet(6, engine({ speed: 101 })));
    assert.match(deck.face('speed'), />101</);
    f1.take(packet(6, engine(), { format: 2024 }));
    assert.equal(f1.car.fault, 'format');
    f1.car.formatAt -= 5000; // no more of them: the game was closed
    await f1.start();
    assert.equal(f1.car.fault, '');
    f1.take(packet(6, engine(), { format: 2024 }));
    f1.stop();
    assert.equal(f1.car.fault, '');
    await f1.start();
    other = '';
  });

  await t.test('a port taken meanwhile is told too', async () => {
    f1.stop();
    const taken = await listen(port);
    await f1.start();
    await sleep(200);
    assert.match(deck.face('new'), /porta em uso[^]*outro programa/);
    await shut(taken);
    await f1.start();
    await sleep(150);
    assert.match(deck.face('new'), /esperando/);
  });

  await t.test('nothing runs while the keys are hidden', async () => {
    for (const view of [...F1_VIEWS, 'new']) deck.emit('willDisappear', view);
    await sleep(50);
    const [sent, asked] = [deck.sent.length, programs.calls.length];
    await shut(await listen(port)); // given back
    await sleep(300);
    assert.deepEqual([deck.sent.length, programs.calls.length], [sent, asked]);
    deck.appear('data', 'speed', { view: 'speed' });
    await sleep(100);
    assert.match(deck.face('speed'), />--</); // no old numbers
    deck.emit('willDisappear', 'speed');
  });

  await t.test('packets of both formats, for any car', () => {
    for (const [format, last] of [[2025, 21], [2026, 23]]) {
      for (const me of [0, last]) {
        f1.reset('');
        for (const [id, fill] of [[2, lap({ pos: 4 })], [6, engine({ gear: -1 })], [7, status()], [10, damage]]) assert.ok(f1.take(packet(id, fill, { format, me })), `${format} ${id} ${me}`);
        assert.deepEqual([f1.car.pos, f1.car.gear, f1.car.compound, f1.car.ers, f1.car.wear[1]], [4, -1, 'M', 50, 20.5]);
      }
    }
    f1.take(packet(16, (b, at) => { b[at] = 1; b[at + 4] = 1; b[at + 8] = 1; }, { format: 2026 }));
    f1.take(packet(6, engine(), { format: 2026 }));
    assert.match(f1Key('wing', f1.car), /ASA ATIVA[^]*ABERTA[^]*ultrap\. pronta/);
    for (const b of [Buffer.alloc(0), Buffer.alloc(29), packet(6, engine(), { me: 3 }).subarray(0, 100)]) assert.equal(f1.take(b), false);
    const odd = packet(6, engine());
    odd.writeUInt16LE(2023, 0);
    assert.equal(f1.take(odd), false);
    assert.match(f1Key('speed', f1.car, { live: false }), /outro formato/);
  });

  await t.test('best, struck out and time trial laps', () => {
    f1.reset('');
    f1.take(packet(2, lap({ last: 90e3 })));
    const history = (best, ...laps) => f1.take(packet(11, (b) => {
      b[HEADER + 1] = laps.length + 1;
      b[HEADER + 3] = best;
      laps.forEach(([time, valid], i) => {
        b.writeUInt32LE(time, HEADER + 7 + i * 14);
        b[HEADER + 7 + i * 14 + 13] = valid;
      });
    }));
    history(2, [91e3, 1], [90e3, 1]);
    assert.match(f1Key('last', f1.car), /1:30\.000[^]*a melhor/);
    history(1, [91e3, 1], [90e3, 0]);
    assert.match(f1Key('last', f1.car), /anulada/);
    f1.take(packet(1, session({ kind: 18 })));
    assert.match(f1Key('gap', f1.car), /contra-relógio/);
  });

  await t.test('every drawing holds its text', () => {
    const states = [{ fault: '' }, { fault: 'port', holder: 'Um programa de nome muito comprido mesmo' }, { fault: 'error' }, { fault: 'format' }, { ...f1.car }];
    f1.reset('');
    f1.take(packet(1, session({ laps: 78 })));
    f1.take(packet(2, lap({ last: 599999, time: 599999, front: 599999, leader: 3599e3, pos: 22, lap: 78, grid: 1, invalid: 1 })));
    f1.take(packet(6, engine({ speed: 65535, gear: 0, revs: 100, drs: 1 })));
    f1.take(packet(7, status({ fuel: -110, compound: 7, age: 255, ers: 9e9 })));
    f1.take(packet(10, (b, at) => { [100, 100, 100, 100].forEach((v, i) => b.writeFloatLE(v, at + i * 4)); b[at + 33] = 100; }));
    states.push({ ...f1.car }, { ...f1.car, broken: 'motor quebrou', trial: true, limiter: true, invalid: false, penalty: 255 });
    f1.take(packet(7, status({ fuel: NaN, ers: NaN })));
    f1.take(packet(10, (b, at) => b.writeFloatLE(Infinity, at)));
    states.push({ ...f1.car });
    for (const car of states) for (const view of F1_VIEWS) for (const live of [true, false]) for (const wear of [true, false]) for (const frame of [0, 3]) checkFace(f1Key(view, car, { live, wear, frame }));
    for (const m of deck.sent) if (m.event === 'setImage') checkFace(decodeURIComponent(m.payload.image));
  });
});
