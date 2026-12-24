'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { temp, sleep, start } = require('../tools/harness');

const now = Date.now();
const agent = (i, running = true) => ({ id: `a${i}`, name: `Agente${i}`, type: 'backend', model: 'claude-opus-5-6', ctx: 4e4, tool: 'Grep', startedAt: now - 6e4, endedAt: now, running });
const session = (i, state = 'idle', more = {}) => ({ id: `s${i}`, host: `local_${i}`, name: `Sessao${i}`, state, reason: '', ask: '', since: now, model: 'claude-opus-5-6', ctx: 9e4, compacts: 0, compactedAt: 0, doneAt: 0, agents: [], ...more });
const POLL = 2300;

test('claude-deck', async (t) => {
  let list = [session(1, 'busy', { agents: [1, 2, 3, 4, 5].map((i) => agent(i, i < 5)), compacts: 2, compactedAt: now - 6e4 }), session(2), session(3)];
  const opened = [];
  const asked = []; // the questions of the stats keys
  fs.mkdirSync(path.join(temp, '.claude-deck'), { recursive: true });
  const resetsAt = new Date(now + 3600e3).toISOString();
  fs.writeFileSync(path.join(temp, '.claude-deck', 'limits.json'), JSON.stringify({ windows: [{ label: '5-hour limit', percentUsed: 33, resetsAt }, { label: 'Weekly · all models', percentUsed: 90, resetsAt }, { label: 'Weekly · Opus', percentUsed: 61, resetsAt }] }));
  const deck = await start('claude-deck', (load) => {
    load('lib/system.js').launch = async (target) => opened.push(target) > 0;
    load('lib/system.js').startMenuApp = async (name) => `shell:${name}`;
    load('sessions.js').read = async () => list;
    load('stats.js').ask = (...how) => asked.push(how);
  });
  const link = (i) => `claude://code/continue?session=local_${i}`;

  // Keys may arrive in any order: their position decides.
  for (const c of [3, 0, 4, 1, 2]) deck.appear('session', `k${c}`, {}, c, 2);
  deck.appear('crew', 'crew');
  deck.appear('alert', 'alert');
  deck.appear('clawd', 'clawd');
  deck.appear('limit5h', 'five');
  deck.appear('limitweek', 'week');
  deck.appear('limitmodel', 'model');
  deck.appear('tokens', 'tokens', { view: 'week' });
  await sleep(POLL);

  await t.test('limits, with the colour of each level', () => {
    assert.match(deck.face('five'), /33%/);
    assert.match(deck.face('five'), /#6FBF73/);
    assert.match(deck.face('week'), /90%/);
    assert.match(deck.face('week'), /#E5534B/);
    assert.match(deck.face('model'), /OPUS[^]*61%/);
    assert.match(deck.face('model'), /#E8B14F/);
  });
  await t.test('a press on a limit shows what is left and is kept', async () => {
    await deck.tap('five');
    assert.match(deck.face('five'), /67%[^]*livre/);
    assert.equal(deck.sent.findLast((m) => m.event === 'setSettings').payload.left, true);
  });
  await t.test('tokens follow their view', () => assert.match(deck.face('tokens'), /7 DIAS/));
  await t.test('how Claude is used: nothing is read before a key shows it', () => {
    assert.equal(asked.length, 0);
    deck.appear('stats', 'record', { view: 'record' });
    deck.appear('stats', 'other', { view: 'nenhuma' });
    assert.equal(asked.length, 1);
    const [[onNews, onFault]] = asked;
    onNews({ progress: 42 });
    assert.match(deck.face('record'), /42%/);
    onFault('no thread');
    assert.match(deck.face('record'), /não deu/);
    assert.match(deck.log(), /stats failed: no thread/);
    const period = { from: now, projects: [{ name: 'loja', share: 100 }] };
    onNews({ report: { periods: { 7: period, 30: period, 0: period }, change: null, record: { day: now, tokens: 2.5e6 } } });
    assert.match(deck.face('record'), /RECORDE[^]*2,5M/);
    assert.match(deck.face('record'), /stroke="#D97757"/); // the frame of the group
    assert.match(deck.face('other'), /PROJETOS[^]*loja/);
    for (const c of ['record', 'other']) deck.emit('willDisappear', c);
  });
  await t.test('sessions, agents and alert', () => {
    assert.match(deck.face('k0'), /Sessao1/);
    assert.match(deck.face('k2'), /Sessao3/);
    assert.match(deck.face('crew'), />4</);
    assert.match(deck.face('alert'), /pensando/);
    assert.match(deck.face('clawd'), /1 ativa/);
  });
  await t.test('a session opens into its context and agents, in pages', async () => {
    await deck.tap('k0');
    assert.match(deck.face('k0'), /voltar/);
    assert.match(deck.face('k1'), /compactada 2x/);
    assert.match(deck.face('k2'), /Agente1/);
    assert.match(deck.face('k4'), /1 de 3/);
    await deck.tap('k4');
    assert.match(deck.face('k2'), /Agente3/);
    await deck.tap('k1');
    assert.equal(opened.pop(), link(1));
    await deck.tap('k0');
    assert.match(deck.face('k0'), /Sessao1/);
  });
  await t.test('holding a session opens the app', async () => {
    await deck.tap('k1', 800);
    assert.equal(opened.pop(), link(2));
  });
  await t.test('the crew key lists every running agent', async () => {
    await deck.tap('crew');
    for (const i of [1, 2, 3, 4]) assert.match(deck.face(`k${i}`), new RegExp(`Agente${i}`));
    await deck.tap('crew');
    assert.match(deck.face('k0'), /Sessao1/);
  });
  await t.test('a waiting session comes first, says what it asks, and a press only opens it', async () => {
    list = [session(6, 'waiting', { reason: 'aprovar?', ask: 'rm -rf build' }), session(1)];
    await sleep(POLL);
    assert.match(deck.face('k0'), /aprovar\?[^]*rm -rf build[^]*Sessao6/);
    assert.match(deck.face('alert'), /aprovar\?/);
    opened.length = 0;
    await deck.tap('k0');
    await deck.tap('alert');
    assert.deepEqual(opened, [link(6), link(6)]);
  });
  await t.test('a new reply is announced until it is opened', async () => {
    list = [session(7, 'idle', { doneAt: Date.now() + 1 })];
    await sleep(POLL);
    assert.match(deck.face('alert'), /pronto!/);
    await deck.tap('alert');
    assert.equal(opened.pop(), link(7));
    assert.doesNotMatch(deck.face('alert'), /pronto!/);
  });
  await t.test('a session of a terminal opens only the app', async () => {
    list = [session(5, 'waiting', { host: '', reason: 'pergunta' })];
    await sleep(POLL);
    await deck.tap('k0');
    assert.equal(opened.pop(), 'shell:Claude');
  });
  await t.test('one broken session does not stop the other keys', async () => {
    list = [session(1, 'idle', { name: 'ruim\ud83d' }), session(4)];
    await sleep(POLL);
    assert.match(deck.face('k1'), /Sessao4/);
  });
});
