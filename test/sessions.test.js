'use strict';
// sessions.js and usage.js over a made-up ~/.claude.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { temp, copy } = require('../tools/harness');

const bin = path.join(copy('claude-deck'), 'bin');
const system = require(path.join(bin, 'lib', 'system.js'));
let sleeps = null; // ids of sleep.exe on each look
system.pids = async () => (sleeps ? sleeps() : []);
system.parents = async () => [process.pid];
system.startOf = async () => 0;
const sessions = require(path.join(bin, 'sessions.js'));
const usage = require(path.join(bin, 'usage.js'));

const claude = path.join(temp, '.claude');
const project = path.join(claude, 'projects', 'C--x');
const transcript = path.join(project, 's1.jsonl');
fs.mkdirSync(path.join(claude, 'sessions'), { recursive: true });
fs.mkdirSync(path.join(project, 's1', 'subagents'), { recursive: true });

const now = Date.now();
const at = (ms) => new Date(now + ms).toISOString();
const add = (file, ...lines) => fs.appendFileSync(file, lines.map((l) => `${JSON.stringify(l)}\n`).join(''));
const state = (more) => fs.writeFileSync(path.join(claude, 'sessions', '1.json'), JSON.stringify({ pid: process.pid, sessionId: 's1', cwd: 'C:\\x', startedAt: now - 6e4, name: 'Nome', status: 'busy', hostSessionId: 'local_1', ...more }));
let n = 0;
const reply = (ms, content, stop = 'tool_use') => ({ type: 'assistant', timestamp: at(ms), message: { id: `m${n++}`, model: 'claude-opus-5-6', stop_reason: stop, usage: { input_tokens: 5, cache_read_input_tokens: 1000, output_tokens: 1 }, content } });
const use = (id, name, input = {}) => ({ type: 'tool_use', id, name, input });
const result = (id) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id }] } });
const say = (text) => ({ type: 'user', message: { content: text } });
const read = async () => (await sessions.read())[0];

test('a session from start to end', async (t) => {
  state();
  add(transcript, say('oi'), reply(-5e4, [use('q', 'AskUserQuestion')]));
  await t.test('an open question waits for the person', async () => {
    const s = await read();
    assert.deepEqual([s.state, s.reason, s.ctx], ['waiting', 'pergunta', 1005]);
  });
  await t.test('a compaction is counted', async () => {
    add(transcript, say('outra'), { type: 'system', subtype: 'compact_boundary', uuid: 'u', timestamp: at(-4e4), compactMetadata: { postTokens: 77 } });
    const s = await read();
    assert.deepEqual([s.state, s.compacts, s.ctx], ['busy', 1, 77]);
  });
  await t.test('a permission prompt shows the command', async () => {
    add(transcript, reply(-3e4, [use('b', 'Bash', { command: 'cd "C:/a b" && git   push' })]));
    state({ status: 'waiting', waitingFor: 'permission prompt' });
    const s = await read();
    assert.deepEqual([s.reason, s.ask], ['aprovar?', 'a b> git push']);
  });
  await t.test('a command held by Blast Radius is told from a plain sleep', async () => {
    state();
    add(transcript, result('b'), reply(-2e4, [use('r', 'Bash', { command: 'rm -rf build' })]));
    sleeps = () => [777]; // the same process on every look
    assert.equal((await read()).state, 'busy');
    let id = 0;
    sleeps = () => [++id];
    assert.deepEqual([(await read()).reason, (await read()).ask], ['confirmar?', 'rm -rf build']);
    sleeps = null;
    add(transcript, result('r'));
    assert.equal((await read()).state, 'busy');
  });
  await t.test('an agent runs, ends and can be put back to work', async () => {
    const file = path.join(project, 's1', 'subagents', 'agent-a');
    fs.writeFileSync(`${file}.meta.json`, JSON.stringify({ agentType: 'backend', description: 'Api' }));
    add(`${file}.jsonl`, say('faz'), reply(-1e4, [use('x', 'Read')]));
    assert.deepEqual([(await read()).agents[0].name, (await read()).agents[0].running], ['Api', true]);
    add(`${file}.jsonl`, result('x'), reply(-9e3, [{ type: 'text', text: 'fim' }], 'end_turn'));
    assert.equal((await read()).agents[0].running, false);
    add(`${file}.jsonl`, { type: 'user', isMeta: true, message: { content: 'mais' } });
    assert.equal((await read()).agents[0].running, true);
  });
  await t.test('a reply is announced and a new prompt takes it back', async () => {
    add(transcript, reply(-5e3, [{ type: 'text', text: 'ok' }], 'end_turn'));
    assert.ok((await read()).doneAt > 0);
    add(transcript, say('mais'));
    assert.equal((await read()).doneAt, 0);
  });
  await t.test('a half written file keeps the last reading; a closed session leaves', async () => {
    fs.writeFileSync(path.join(claude, 'sessions', '1.json'), '{"pid":');
    assert.equal((await read()).id, 's1');
    fs.rmSync(path.join(claude, 'sessions', '1.json'));
    assert.equal(await read(), undefined);
  });
  await t.test('the task that updates the limits is not listed', async () => {
    add(path.join(project, 's2.jsonl'), say('<scheduled-task name="limites" file="x">\nThis is an automated run.\n[claude-deck-limits]\nTarefa curta'));
    state({ sessionId: 's2' });
    assert.equal(await read(), undefined);
    add(path.join(project, 's4.jsonl'), say('Crie uma tarefa agendada com o texto abaixo.\n[claude-deck-limits]\nTarefa curta'));
    state({ sessionId: 's4' });
    assert.equal((await read()).id, 's4'); // the session where the person asks for the task
  });
});

test('tokens are summed per period', async () => {
  const file = path.join(project, 's3.jsonl');
  add(file, { ...reply(-3600e3, []), message: { ...reply(0, []).message, id: 'old' } }, { ...reply(-6e4, []), message: { ...reply(0, []).message, id: 'new' } });
  await usage.scan();
  const msgs = (end) => usage.summarize(now, end).window.msgs;
  assert.equal(msgs(now + 3600e3) - msgs(now - 600e3), 1); // before the reset it no longer counts
});

test('the limits file', async (t) => {
  const file = path.join(temp, 'limits.json');
  const load = (x) => {
    fs.writeFileSync(file, typeof x === 'string' ? x : JSON.stringify({ windows: x.map(([label, percentUsed]) => ({ label, percentUsed, resetsAt: at(36e5) })) }));
    return usage.readLimits(file);
  };
  await t.test('five hours, week and model', () => {
    const l = load([['5-hour limit', 11], ['Weekly · all models', 43], ['Weekly · Sonnet', 10], ['Weekly · Opus', 46]]);
    assert.deepEqual([l.five.pct, l.week.pct, l.model.name, l.model.pct], [11, 43, 'Opus', 46]);
  });
  await t.test('half written: the last good one stays', () => assert.equal(load('{"windows":[').five.pct, 11));
  await t.test('null is no data, zero is zero', () => {
    assert.equal(load([['5-hour limit', null]]).five, null);
    assert.equal(load([['5-hour limit', 0]]).five.pct, 0);
  });
  await t.test('no file: nothing', () => {
    fs.rmSync(file);
    assert.equal(usage.readLimits(file), null);
  });
});
