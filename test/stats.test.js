'use strict';
// How Claude is used over time: the transcripts read, the sums, the faces and
// the thread behind the keys.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { temp, sleep, start, copy } = require('../tools/harness');

const root = copy('claude-deck');
const stats = require(path.join(root, 'bin', 'stats.js'));
const usage = require(path.join(root, 'bin', 'usage.js'));
const faces = require(path.join(root, 'bin', 'faces.js'));

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const now = new Date(2026, 11, 23, 18).getTime(); // a Wednesday
const inHome = (...parts) => path.join(temp, ...parts);
const scratch = inHome('AppData', 'Local', 'Temp', 'x');
let ids = 0;

const answer = ({ ts, cwd = inHome('projetos', 'loja'), id = `m${ids++}`, model = 'claude-opus-5-6', tokens = 100, tools = [] }) => `${JSON.stringify({ type: 'assistant', timestamp: new Date(ts).toISOString(), cwd, message: { id, model, usage: { input_tokens: tokens, output_tokens: 0 }, content: tools.map(([call, name, input]) => ({ type: 'tool_use', id: call, name, input })) } })}\n`;
const result = (id, { text = 'ok', error, patch, type } = {}) => `${JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text }], ...(error ? { is_error: true } : {}) }] }, ...(patch ? { toolUseResult: { type, structuredPatch: patch.length ? [{ lines: patch }] : [] } } : {}) })}\n`;
const add = (name, ...lines) => {
  const file = path.join(usage.PROJECTS_DIR, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, lines.join(''));
};
const shares = (report) => Object.fromEntries(report.projects.map((p) => [p.name, Math.round(p.share)]));

// Every text must fit the key and no value may be missing.
function wellDrawn(face, what) {
  assert.doesNotMatch(face, /NaN|undefined|Infinity|null/, what);
  for (const [, attrs, str] of face.matchAll(/<text ([^>]*)>([^<]*)</g)) {
    const of = (name) => new RegExp(`(?:^| )${name}="([^"]*)"`).exec(attrs)[1];
    const width = [...str.replace(/&\w+;/g, '&')].length * Number(of('font-size')) * 0.53;
    const x = Number(of('x'));
    const [left, right] = { middle: [x - width / 2, x + width / 2], end: [x - width, x] }[(/text-anchor="(\w+)"/.exec(attrs) || [])[1]] || [x, x + width];
    assert.ok(Number(of('font-size')) > 0 && left >= -2 && right <= 146 && Number(of('y')) <= 142, `${what}: "${str}" ${left} to ${right}`);
  }
}

test('the project of a folder', () => {
  const names = stats.readNames(inHome('nenhum.json'));
  const of = (cwd) => stats.projectOf(cwd, names, 'C:\\casa');
  assert.equal(of('C:\\casa\\Documents\\GitHub\\loja\\src\\x'), 'loja');
  assert.equal(of('C:/casa/OneDrive - Empresa/Área de Trabalho/loja'), 'loja');
  assert.equal(of('c:\\CASA\\source\\repos\\loja\\.claude\\worktrees\\agent-1'), 'loja');
  assert.equal(of('C:\\dev\\loja'), 'loja');
  assert.equal(of('C:\\casa2\\x'), 'casa2');
  for (const cwd of ['C:\\casa', 'C:\\casa\\.claude', 'C:\\casa\\Projects', undefined]) assert.equal(of(cwd), 'Geral');
  assert.equal(of('C:\\casa\\AppData\\Local\\Temp\\x'), '');
});

test('data/projects.json adds to the folders known', () => {
  const file = inHome('projects.json');
  fs.writeFileSync(file, '\uFEFF{"skip":["Faculdade"],"names":{"Loja-V2":"Loja","dev":"Meu Dev"}}');
  const names = stats.readNames(file);
  const of = (cwd) => stats.projectOf(cwd, names, 'C:\\casa');
  assert.equal(of('C:\\casa\\faculdade\\documentos\\loja-v2'), 'Loja');
  assert.equal(of('C:\\casa\\dev\\x'), 'Meu Dev'); // a name of its own wins
  for (const broken of ['{', 'null', '{"skip":3,"names":null}']) {
    fs.writeFileSync(file, broken);
    assert.equal(stats.projectOf('C:\\casa\\projetos\\loja', stats.readNames(file), 'C:\\casa'), 'loja');
  }
});

test('lines changed and tool names', () => {
  const changed = (a, b) => Object.values(stats.changed(a, b)).join('/');
  assert.deepEqual([changed('a\nb\nc', 'a\nX\nY\nc'), changed('a', 'a'), changed('', 'a\nb'), changed('a\na', 'a'), changed(undefined, 'q')], ['2/1', '0/0', '2/0', '0/1', '1/0']);
  assert.deepEqual(['PowerShell', 'mcp__Claude_Browser__computer', 'mcp__computer-use__zoom', 'mcp__x__do_it', 'mcp__ccd_turn__wrap_up'].map(stats.toolName), ['Terminal', 'Navegador', 'Tela', 'do_it', 'Do app']);
});

test('transcripts are summed', async (t) => {
  add('p/s1.jsonl',
    answer({ ts: now - HOUR, id: 'A', tokens: 50 }),
    answer({ ts: now - HOUR, id: 'A', tokens: 300, tools: [['t1', 'Edit', { old_string: 'a\nb', new_string: 'a\nc\nd' }], ['t2', 'Write', { content: '1\n2\n3\n' }], ['t3', 'Edit', { old_string: 'x', new_string: 'y' }], ['t4', 'Bash', {}]] }),
    result('t1', { patch: [' a', '-b', '+c', '+d', '+e'] }), result('t2', { text: 'File created successfully at: x' }), result('t3', { error: true }),
    answer({ ts: now - HOUR + 120e3, cwd: scratch }),
    answer({ ts: now - 3 * DAY, cwd: temp }),
    answer({ ts: now, model: '<synthetic>', tokens: 9e9 }),
    '{broken "type":"assistant" "usage"\n');
  add('p/s2.jsonl', answer({ ts: now - HOUR, id: 'A', tokens: 300 }), answer({ ts: now - 10 * DAY, tokens: 1000 }), answer({ ts: now - 20 * DAY, tokens: 5 }));
  add('p/task.jsonl', `${JSON.stringify({ type: 'user', message: { content: `<scheduled-task name="limites"> ${usage.TASK_MARK}` } })}\n`, answer({ ts: now - HOUR, tokens: 7e6 }));
  await stats.scan();
  const week = stats.summarize(7, now);
  const all = stats.summarize(0, now);

  await t.test('copies count once, the last line wins, scratch stays with its project, the limits task is left out', () => assert.deepEqual(shares(week), { loja: 80, Geral: 20 }));
  await t.test('lines: the patch, a new file, not a failed edit', () => assert.deepEqual([week.added, week.removed], [6, 1]));
  await t.test('tools, time, days and hours', () => {
    assert.deepEqual(week.tools.map((x) => [x.name, x.share]), [['Editar', 50], ['Criar', 25], ['Terminal', 25]]);
    assert.deepEqual([week.ms, week.days, all.days, week.hours[17], week.hours[18]], [600e3, 2, 4, 2, 1]);
  });
  await t.test('where the periods start', () => {
    assert.equal(week.from, new Date(2026, 11, 17).getTime());
    assert.equal(all.from, new Date(2026, 11, 3).getTime());
    assert.equal(stats.summarize(30, now).from, all.from);
  });
  await t.test('a weekday counts by how often it came', () => assert.ok(Math.abs(all.week[3] - 2 / 3) < 1e-9));
  await t.test('the week before and the record', () => {
    const { change, record } = stats.overall(now);
    assert.equal(Math.round(change), -50);
    assert.deepEqual(record, { day: new Date(2026, 11, 13).getTime(), tokens: 1000 });
  });
  await t.test('agents: a file written over counts nothing, a new one and a notebook do', async () => {
    add('p/s1/subagents/agent-1.jsonl',
      answer({ ts: now - HOUR, cwd: scratch, tokens: 0, tools: [['w1', 'Write', { content: '1\n2' }], ['w2', 'Write', { content: '1\n2' }], ['w3', 'Write', { content: '1\n2\n3' }], ['w4', 'NotebookEdit', { new_source: 'a\nb' }]] }),
      result('w1', { text: 'The file x has been updated successfully.' }), result('w2', { text: 'File created successfully at: y' }), result('w3', { patch: [], type: 'update' }));
    await stats.scan();
    const after = stats.summarize(7, now);
    assert.deepEqual([after.added - week.added, after.removed], [4, week.removed]);
    assert.deepEqual(shares(after), shares(week));
  });
  await t.test('a half written line waits for its end', async () => {
    add('p/s1.jsonl', answer({ ts: now - 60e3, tokens: 500 }).trimEnd());
    await stats.scan();
    assert.equal(Math.round(stats.overall(now).change), -50);
    add('p/s1.jsonl', '\n');
    await stats.scan();
    assert.equal(Math.round(stats.overall(now).change), 0);
    const names = { ...stats.readNames(), names: new Map([[Object.keys(shares(stats.summarize(0, now)))[0].toLowerCase(), 'Outro nome']]) };
    await stats.scan(undefined, undefined, names); // a new name counts for what was read before, too
    assert.equal(Math.round(stats.overall(now).change), 0);
    assert.ok(stats.summarize(0, now).projects.some((p) => p.name === 'Outro nome'));
    await stats.scan();
    let steps = 0;
    await stats.scan(() => steps++);
    assert.equal(steps, 0);
  });
  await t.test('every face is well drawn, also with nothing or a lot in it', () => {
    const none = { from: now, days: 0, projects: [], tools: [], hours: Array(24).fill(0), week: Array(7).fill(0), added: 0, removed: 0, ms: 0 };
    const lots = { ...none, days: 200, ms: 4000 * HOUR, added: 1234567, removed: 7654321, hours: Array(24).fill(9), week: Array(7).fill(9), projects: [{ name: 'WWWWMMMM WWWW MMMM', share: 100 }, { name: '<a&b>', share: 0.4 }], tools: [{ name: 'uma_ferramenta_bem_comprida', share: 99.6 }] };
    for (const [period, o] of [[none, { change: null, record: null }], [lots, { change: 123456, record: { day: now, tokens: 9.9e11 } }], [all, stats.overall(now)]]) {
      for (const view of faces.STATS_VIEWS) {
        for (const extra of [{}, { stale: true, failed: true, page: 7 }]) wellDrawn(faces.framed(faces.statsKey(view, { periods: { 7: period }, ...o }, 7, extra), 'stats'), view);
        for (const extra of [{ progress: 100 }, { failed: true }]) wellDrawn(faces.statsKey(view, null, 0, extra), view);
      }
    }
    const face = (view, o, more = {}) => faces.statsKey(view, { periods: { 7: { ...none, ...o } }, change: 0, record: null, ...more }, 7);
    assert.match(face('projects', { projects: lots.projects }), /&lt;a&amp;b&gt;[^]*&lt;1%/);
    assert.match(face('time', { ms: 25 * 60e3, days: 1 }), />25m</);
    assert.match(face('change', {}, { change: -0.3 }), />0%</);
    assert.match(face('change', {}, { change: -22.4 }), />−22%</);
    assert.match(face('hours', { hours: none.hours.with(15, 2) }), />PICO 15H</);
    assert.match(face('week', { week: none.week.with(0, 2) }), />MAIS USO DOM</);
  });
});

test('the keys, with the thread that reads for them', async (t) => {
  fs.rmSync(path.join(usage.PROJECTS_DIR, 'p'), { recursive: true });
  for (let i = 0; i < 5; i++) add('p/novo.jsonl', answer({ ts: Date.now() - 60e3, cwd: inHome('projetos', `app${i}`), tokens: 100 * (i + 1) }));
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });
  fs.writeFileSync(path.join(root, 'data', 'projects.json'), '{"names":{"app4":"Principal"}}');
  const deck = await start('claude-deck');
  deck.appear('stats', 'list');
  deck.appear('stats', 'period', { view: 'period' });
  deck.appear('stats', 'time', { view: 'time' });
  assert.match(deck.face('list'), /lendo/);
  for (let i = 0; i < 80 && !/PROJETOS/.test(deck.face('list')); i++) await sleep(100);

  await t.test('a press turns the page of a list', async () => {
    assert.match(deck.face('list'), /PROJETOS 1\/2[^]*Principal/);
    await deck.tap('list');
    assert.match(deck.face('list'), /PROJETOS 2\/2[^]*app0/);
  });
  await t.test('and any other key changes the period of all', async () => {
    assert.match(deck.face('period'), /7 dias/);
    await deck.tap('time');
    assert.match(deck.face('period'), /30 dias/);
    assert.match(deck.face('list'), /1\/2/);
    await deck.tap('period');
    assert.match(deck.face('period'), /tudo/);
    await deck.tap('period');
    assert.match(deck.face('period'), /7 dias/);
  });
  await t.test('one question at a time, asked again and again', async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve, reject) => {
        stats.ask((news) => news.report && resolve(), reject);
        stats.ask(reject, reject);
      });
    }
  });
});
