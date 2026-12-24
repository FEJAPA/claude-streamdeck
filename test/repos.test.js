'use strict';
// The GitHub and GitLab keys, with gh and glab made up.
const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { programs, start, sleep } = require('../tools/harness');

for (const name of ['GH_TOKEN', 'GITHUB_TOKEN', 'GITLAB_TOKEN', 'GITLAB_ACCESS_TOKEN', 'OAUTH_TOKEN']) delete process.env[name];
for (const name of ['LOCALAPPDATA', 'ProgramFiles', 'ProgramFiles(x86)']) process.env[name] = 'none';

const DAY = 864e5;
const realNow = Date.now;
const absent = () => Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
const checks = (s) => ({ statusCheckRollup: s && { state: s } });
const github = ({ prs = [], repos = [], review = 0, total = prs.length } = {}) => JSON.stringify({
  data: {
    viewer: {
      contributionsCollection: { contributionCalendar: { weeks: Array.from({ length: 53 }, (_, i) => ({ contributionDays: Array.from({ length: i === 52 ? 4 : 7 }, () => ({ contributionCount: i % 5 })) })) } },
      pullRequests: { totalCount: total, nodes: prs.map((s, i) => ({ number: i + 1, url: `https://github.com/o/app/pull/${i + 1}`, repository: { name: 'app' }, commits: { nodes: [{ commit: checks(s) }] } })) },
      repositories: { nodes: repos.map(([name, s, days]) => ({ name, url: `https://github.com/o/${name}`, pushedAt: new Date(realNow() - days * DAY).toISOString(), defaultBranchRef: s === 0 ? null : { target: checks(s) } })) },
    },
    review: { issueCount: review },
  },
});
const mr = (iid, { s, host = 'gitlab.com', ...rest } = {}) => ({ iid: String(iid), webUrl: `https://${host}/g/app/-/merge_requests/${iid}`, conflicts: false, approved: false, project: { name: 'app' }, resolvableDiscussionsCount: 0, resolvedDiscussionsCount: 0, headPipeline: s ? { status: s } : null, ...rest });
const gitlab = ({ mine = [], review = [], count = mine.length, asked = review.length } = {}) => JSON.stringify({
  data: { currentUser: { username: 'eu', mine: { count, nodes: mine }, review: { count: asked, nodes: review.map((by, i) => ({ webUrl: `https://gitlab.com/g/rev/-/merge_requests/${i + 1}`, approvedBy: { nodes: by.map((username) => ({ username })) } })) } } },
});

// How the two programs answer; each part may be changed by a test.
const gh = { here: true, user: 'eu\n', api: github() };
const glab = { here: true, user: 'eu\n', host: 'gitlab.com\n', api: () => gitlab(), events: '' };
const envs = []; // what each glab was given
programs.answer = async (file, args, options) => {
  if (file === 'glab' && args.startsWith('api')) envs.push(options.env);
  const it = file === 'gh' ? gh : file === 'glab' ? glab : null;
  if (!it) return null;
  if (!it.here) return absent();
  if (args === '--version') return 'version 1\n';
  if (args.startsWith('config get user')) return it.user;
  if (args === 'config get host') return it.host;
  if (file === 'gh') return it.api;
  return args.includes('graphql') ? it.api(/--hostname (\S+)/.exec(args)[1]) : it.events;
};

// Everything drawn is valid and inside the key.
function valid(face) {
  assert.doesNotMatch(face, /NaN|undefined|Infinity|null|\[object/);
  for (const [, x, y, anchor, size, str] of face.matchAll(/<text x="([\d.]+)" y="([\d.]+)" text-anchor="(\w+)"[^>]*font-size="([\d.]+)"[^>]*>([^<]*)</g)) {
    const width = Number(size) * [...str].reduce((w, c) => w + (/[MW@%]/.test(c) ? 0.98 : /[A-ZÀ-Ý&mw]/.test(c) ? 0.74 : 0.53), 0);
    assert.ok(anchor === 'middle' && x - width / 2 >= 0 && Number(x) + width / 2 <= 144 && y <= 140, `outside: ${str} ${size}`);
  }
}

let deck;
let faces;
const bin = (file) => require(path.join(deck.root, 'bin', file));
const opened = () => programs.calls.filter((c) => c.startsWith('rundll32')).map((c) => c.split(' ').pop());
const asked = (host) => programs.calls.filter((c) => c.startsWith('glab') && c.includes(`--hostname ${host} `)).length;

test('starts', async () => {
  deck = await start('repos');
  faces = bin('faces.js');
});

test('github: what the answer says', () => {
  const hub = bin('github.js');
  const p = (o) => hub.parse(github(o));
  const key = (o, frame = 0) => {
    const face = faces.hubKey('github', p(o), frame);
    valid(face);
    return face;
  };
  assert.equal(p({ prs: ['SUCCESS', 'SUCCESS'] }).state, 'ok');
  assert.deepEqual([p({ prs: [null, 'SUCCESS'] }).state, p({ prs: [null, 'SUCCESS'] }).passed], ['part', 1]);
  assert.equal(p({ prs: [null], repos: [['a', 'SUCCESS', 1]] }).state, ''); // a green main says nothing of it
  assert.equal(p({ prs: ['SUCCESS'], total: 35 }).state, 'part'); // not all were read
  assert.equal(p({ prs: ['SUCCESS', 'PENDING', 'FAILURE'] }).what, 'app #3');
  assert.equal(p({ repos: [['a', 'FAILURE', 1]] }).url, 'https://github.com/o/a/actions');
  assert.equal(p({ repos: [['a', 'FAILURE', 30]] }).state, '');
  assert.equal(p({ repos: [['a', 0, 1]] }).state, ''); // empty repository
  assert.equal(p({ prs: ['SUCCESS'], review: 2 }).url, 'https://github.com/pulls/review-requested');
  assert.equal(hub.parse(github({ prs: ['FAILURE'] }).replace('https://github.com/o/app/pull/1', 'file:///c:/x.exe')).url, hub.HOME);
  assert.equal(hub.parse(github({ prs: ['FAILURE'] }).replace('https://github.com/o', 'https://github.com.x.com/o')).url, hub.HOME);
  assert.ok(hub.parse(github().replace(/}$/, ',"errors":[{"type":"FORBIDDEN"}]}')));
  for (const bad of [null, '', '{}', '{"data":null}', '<html>']) assert.equal(hub.parse(bad), null);
  assert.deepEqual(hub.parse('{"message":"Bad credentials","status":"401"}'), { fault: 'login' });
  assert.match(key({ review: 2 }), /0 PRs[^]*2 p\/ revisar/);
  assert.match(key({ prs: ['SUCCESS'], review: 2 }, 20), /1 PR<[^]*testes ok/);
  assert.match(key({}), /tudo em dia/);
  assert.match(key({ prs: ['EXPECTED'] }, 6), /testando\.\.\./);
  assert.match(key({ total: 1234 }), /1234 PRs/);
});

test('gitlab: what the answer says', () => {
  const hub = bin('gitlab.js');
  const p = (o) => hub.parse(gitlab(o));
  const weeks = hub.weeksOf(new Map(), Date.now());
  const key = (o, frame = 0) => {
    const face = faces.hubKey('gitlab', { ...p(o), weeks }, frame);
    valid(face);
    return face;
  };
  assert.deepEqual([p().open, p().url], [0, 'https://gitlab.com/dashboard/merge_requests']);
  assert.equal(p({ review: [[], ['eu'], ['outra']] }).review, 2); // not approved by me yet
  assert.equal(p({ review: [['eu']], asked: 31 }).review, 30);
  assert.match(p({ review: [['eu'], []] }).url, /rev\/-\/merge_requests\/2$/);
  assert.equal(p({ mine: [mr(1, { s: 'SUCCESS' })] }).state, 'ok');
  assert.equal(p({ mine: [mr(1, { s: 'SUCCESS' })], count: 40 }).state, 'part');
  assert.equal(p({ mine: [mr(1, { s: 'MANUAL' })] }).state, '');
  for (const s of ['PENDING', 'CREATED', 'RUNNING']) assert.equal(p({ mine: [mr(1, { s })] }).state, 'run');
  assert.equal(p({ mine: [mr(1, { s: 'RUNNING' }), mr(2, { conflicts: true }), mr(3, { s: 'FAILED' })] }).what, 'app !3');
  assert.equal(p({ mine: [mr(1, { s: 'RUNNING' }), mr(2, { conflicts: true })] }).what, 'app !2');
  assert.match(key({ mine: [mr(123, { s: 'FAILED', project: { name: 'Um projeto de nome bem comprido' } })] }), />falhou !123</);
  const all = { mine: [mr(1, { s: 'SUCCESS', approved: true, resolvableDiscussionsCount: 3, resolvedDiscussionsCount: 2 })], review: [[]] };
  ['1 p/ revisar', '1 comentário<', 'aprovado: 1/1', 'testes ok'].forEach((what, i) => assert.ok(key(all, i * 20).includes(what)));
  for (const out of ['{"error":"invalid_token"}', '{"message":"401 Unauthorized"}', '{"data":{"currentUser":null}}']) assert.deepEqual(hub.parse(out), { fault: 'login' });
  for (const bad of [null, '', '{}', '<html>', '{"data":null}']) assert.equal(hub.parse(bad), null);
  for (const url of ['https://gitlab.com.x.com/a', 'https://gitlab.com:a@outro/a', 'http://gitlab.com/a', 'file:///c:/x.exe', 'https://gitlab.com/a b', null]) {
    assert.equal(p({ mine: [mr(1, { webUrl: url })] }).url, hub.homeOf('gitlab.com'));
  }
  const now = new Date(2026, 11, 23, 15).getTime();
  const squares = hub.weeksOf(new Map([['2026-12-23', 5], ['2026-12-20', 2], ['2026-12-19', 7], ['2026-09-06', 1]]), now);
  assert.deepEqual([squares.length, squares[15], squares[14][6], squares[0][0]], [16, [2, 0, 0, 5], 7, 1]);
});

test('gitlab: the server typed', () => {
  const { hostOf } = bin('gitlab.js');
  for (const [typed, host] of [[undefined, 'gitlab.com'], ['  ', 'gitlab.com'], ['https://Git.Example.org/', 'git.example.org'], ['git.example.org:443', 'git.example.org'], ['localhost', 'localhost']]) assert.equal(hostOf(typed), host);
  for (const bad of ['-X', '--method', 'a b', 'git.example.org/grupo', 'http://git.example.org', 'eu@localhost', 'a..b', 'a.', 'a-', 'a:', 'git.example.org:8443', 'a&calc', 'a\nb']) assert.equal(hostOf(bad), '', bad);
});

test('github: on the key', async () => {
  gh.api = github({ prs: [null, 'SUCCESS'] });
  deck.appear('github', 'g');
  await sleep(50);
  assert.match(deck.faces('g')[0], />\.\.\.</);
  assert.match(deck.face('g'), /2 PRs[^]*testes ok: 1\/2/);
  Date.now = () => realNow() + 60 * 60e3; // hidden for an hour: old numbers are not shown as new
  deck.appear('github', 'g');
  Date.now = realNow;
  assert.match(deck.face('g'), />\.\.\.</);
  await sleep(250);
  assert.match(deck.face('g'), /2 PRs/);
  const drawn = deck.faces('g').length;
  await sleep(500);
  assert.equal(deck.faces('g').length, drawn); // still when nothing moves
  gh.api = github({ prs: ['FAILURE'] });
  await deck.tap('g');
  assert.equal(opened().pop(), 'https://github.com/o/app/pull/1');
  assert.match(deck.face('g'), /1 PR<[^]*falhou app #1/);
  gh.api = null; // no connection
  await deck.tap('g');
  assert.equal(opened().pop(), 'https://github.com/o/app/pull/1');
  assert.match(deck.face('g'), /falhou app #1/); // one failure keeps the numbers
  await sleep(1300);
  assert.ok(new Set(deck.faces('g').slice(-3)).size > 1); // blinks
  Date.now = () => realNow() + 11 * 60e3;
  await sleep(300);
  Date.now = realNow;
  assert.match(deck.faces('g').findLast((f) => f.includes('sem resposta')), /1 PR</);
});

test('no program, no login and no connection are told apart', async () => {
  gh.user = '';
  await deck.tap('g');
  assert.match(deck.face('g'), /faça login[^]*no gh/);
  gh.here = false;
  await deck.tap('g');
  assert.match(deck.face('g'), /instale[^]*o gh/);
  Object.assign(gh, { here: true, user: 'eu\n', api: github() });
  await deck.tap('g');
  assert.match(deck.face('g'), /0 PRs/);
  Object.assign(glab, { api: () => null, events: null });
  deck.appear('gitlab', 'off', { host: 'off.example.org' });
  await sleep(50);
  assert.match(deck.face('off'), /sem resposta/);
  glab.user = '\n';
  await deck.tap('off');
  assert.match(deck.face('off'), /faça login[^]*no glab/);
  assert.equal(opened().pop(), 'https://off.example.org/dashboard/merge_requests');
  glab.here = false;
  await deck.tap('off');
  assert.match(deck.face('off'), /instale[^]*o glab/);
  Object.assign(glab, { here: true, user: 'eu\n' });
  deck.emit('willDisappear', 'off');
});

test('gitlab: each server on its own', async () => {
  const at = (days) => {
    const d = new Date();
    return `${JSON.stringify({ created_at: new Date(d.getFullYear(), d.getMonth(), d.getDate() - days, 12).toISOString() })}\n`;
  };
  glab.events = at(0) + at(0) + at(1);
  glab.api = (host) => (host === 'git.example.org' ? gitlab({ mine: [mr(7, { s: 'FAILED', host })] }) : gitlab({ mine: [mr(1), mr(2)] }));
  deck.appear('gitlab', 'a');
  deck.appear('gitlab', 'b', { host: 'https://git.example.org/' });
  deck.appear('gitlab', 'c', { host: 'GIT.example.org' }); // the same one: read once
  await sleep(50);
  assert.match(deck.face('a'), /2 MRs[^]*sem testes/);
  assert.match(deck.face('b'), /1 MR<[^]*falhou app !7/);
  assert.match(deck.face('c'), /falhou app !7/);
  assert.equal(asked('git.example.org'), 2); // the numbers and the activity
  await deck.tap('b');
  assert.equal(opened().pop(), 'https://git.example.org/g/app/-/merge_requests/7');
  glab.api = (host) => (host === 'git.example.org' ? '{"error":"invalid_token"}' : gitlab());
  await deck.tap('b');
  assert.match(deck.face('b'), /faça login/);
  assert.match(deck.face('a'), /2 MRs/);
  const hub = bin('gitlab.js');
  const days = async (r) => (await r.more).flat().slice(-2);
  assert.deepEqual(await days(await hub.read('gitlab.com')), [1, 2]); // read again, nothing twice
  glab.events = null;
  assert.deepEqual(await days(await hub.read('gitlab.com')), [1, 2]);
  const fresh = await hub.read('novo.example.net'); // the activity was never read: no squares, not empty ones
  assert.deepEqual([fresh.weeks, await fresh.more], [null, null]);
  assert.doesNotMatch(faces.hubKey('gitlab', fresh), /y="92"/);
  glab.events = at(0);
  glab.api = () => gitlab().replaceAll('"eu"', '"outra"'); // another login: nothing of the first person is left
  assert.deepEqual(await days(await hub.read('gitlab.com')), [0, 1]);
  const now = glab.api;
  let old = 0;
  glab.api = () => { // an older GitLab
    old += 1;
    return old === 1 ? '{"errors":[{"message":"doesn\'t accept argument \'includeArchived\'"}]}' : now();
  };
  assert.equal((await hub.read('gitlab.com')).open, 0);
  assert.equal(old, 2);

  // A token of the environment goes to its own server only.
  const given = async (host) => {
    envs.length = 0;
    await (await hub.read(host)).more;
    return [...new Set(envs.map((e) => e.GITLAB_TOKEN))];
  };
  process.env.GITLAB_TOKEN = 'made-up';
  assert.deepEqual([await given('gitlab.com'), await given('git.example.org')], [['made-up'], [undefined]]);
  process.env.GITLAB_HOST = 'https://git.example.org';
  assert.deepEqual([await given('gitlab.com'), await given('git.example.org')], [[undefined], ['made-up']]);
  delete process.env.GITLAB_HOST;
  glab.host = 'git.example.org\n'; // the server glab was set up for
  assert.deepEqual([await given('gitlab.com'), await given('git.example.org')], [[undefined], ['made-up']]);
  glab.host = null; // slow to say: nothing is asked, and it is not a missing login
  envs.length = 0;
  assert.equal(await hub.read('gitlab.com'), null);
  assert.equal(envs.length, 0);
  glab.host = 'gitlab.com\n';
  delete process.env.GITLAB_TOKEN;

  // The numbers fail but the activity is read, then someone else logs in.
  const answers = glab.api;
  glab.events = at(0);
  glab.api = () => null;
  await hub.read('dois.example.net');
  await sleep(50);
  glab.events = null;
  glab.api = answers;
  const next = await hub.read('dois.example.net');
  assert.deepEqual([next.weeks, await next.more], [null, null]);

  // Days that were not read are not shown as empty.
  glab.events = at(0);
  assert.ok(await (await hub.read('dois.example.net')).more);
  glab.events = null;
  Date.now = () => realNow() + 2 * DAY;
  const later = await hub.read('dois.example.net');
  assert.deepEqual([later.weeks, await later.more], [null, null]);
  Date.now = realNow;
  glab.api = () => gitlab();
  glab.events = '';
});

test('a server being typed is not asked', async () => {
  for (const host of ['novo', 'novo.exam', 'novo.example.org']) deck.emit('didReceiveSettings', 'c', { payload: { settings: { host } } });
  await sleep(100);
  assert.equal(asked('novo.example.org'), 0);
  await sleep(1600);
  assert.deepEqual([asked('novo'), asked('novo.exam'), asked('novo.example.org')], [0, 0, 2]);
  deck.emit('didReceiveSettings', 'c', { payload: { settings: { host: '--method POST' } } });
  assert.match(deck.face('c'), /servidor[^]*inválido/);
  const calls = programs.calls.length;
  await deck.tap('c');
  assert.equal(deck.count('showAlert', 'c'), 1);
  assert.equal(programs.calls.length, calls);
});

test('only reads, draws well, and stops when hidden', async () => {
  const calls = programs.calls.filter((c) => /^(gh|glab) /.test(c));
  assert.ok(calls.every((c) => /^\w+ (api|--version|config get (user|host))/.test(c) && !/mutation|--method|-X |token/i.test(c)));
  for (const m of deck.sent.filter((s) => s.event === 'setImage')) valid(decodeURIComponent(m.payload.image));
  for (const kind of ['github', 'gitlab']) for (const fault of ['missing', 'login', 'host']) valid(faces.hubKey(kind, { fault }));
  for (const c of ['g', 'a', 'b', 'c']) deck.emit('willDisappear', c);
  await sleep(50);
  const before = [deck.sent.length, programs.calls.length];
  Date.now = () => realNow() + DAY; // everything is due
  await sleep(10.3e3); // one whole tick
  Date.now = realNow;
  assert.deepEqual([deck.sent.length, programs.calls.length], before);
  assert.equal(deck.log().trim().split('\n').length, 1); // connected, and no error
});
