'use strict';
// Open merge requests, reviews asked for and the activity of the last weeks,
// read with the GitLab CLI and the login it already has, from gitlab.com or any
// other server. Nothing is changed on GitLab.
const { run } = require('./lib/system');
const { find, whyNot } = require('./cli');

const PLACES = ['%LOCALAPPDATA%\\Programs\\glab\\glab.exe', '%ProgramFiles%\\glab\\glab.exe', '%ProgramFiles(x86)%\\glab\\glab.exe'];
const DAY = 864e5;
const WEEKS = 16;
const QUERY = `{currentUser{username
  mine:authoredMergeRequests(state:opened,includeArchived:false,first:30,sort:UPDATED_DESC){count nodes{iid webUrl conflicts approved project{name} resolvableDiscussionsCount resolvedDiscussionsCount headPipeline{status}}}
  review:reviewRequestedMergeRequests(state:opened,includeArchived:false,first:30,sort:UPDATED_DESC){count nodes{webUrl approvedBy{nodes{username}}}}
}}`;

// The server a person typed or pasted; gitlab.com when empty, '' when it is no
// name of one. glab takes no port.
const LABEL = '[a-z0-9]([a-z0-9-]*[a-z0-9])?';
const HOST = new RegExp(`^${LABEL}(\\.${LABEL})*$`);
function hostOf(typed) {
  const host = String(typed || '').trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/+$/, '').replace(/:443$/, '') || 'gitlab.com';
  return HOST.test(host) ? host : '';
}
// glab sends a token of the environment to whatever server it is told to ask, so
// it only gets one for the server that token is of: the one named next to it, or
// else the one glab was set up for.
const TOKENS = ['GITLAB_TOKEN', 'GITLAB_ACCESS_TOKEN', 'OAUTH_TOKEN'];
// null when glab did not say.
async function ownsToken(glab, host) {
  if (!TOKENS.some((name) => process.env[name])) return false;
  const named = process.env.GITLAB_HOST || process.env.GITLAB_URI || process.env.GL_HOST || await run(glab, ['config', 'get', 'host']);
  return named === null ? null : host === hostOf(named);
}

const homeOf = (host) => `https://${host}/dashboard/merge_requests`;

const RUNNING = ['CREATED', 'WAITING_FOR_RESOURCE', 'PREPARING', 'WAITING_FOR_CALLBACK', 'PENDING', 'RUNNING'];
const stateOf = (pipeline) => {
  const s = pipeline && pipeline.status;
  return s === 'FAILED' ? 'fail' : RUNNING.includes(s) ? 'run' : s === 'SUCCESS' ? 'ok' : '';
};
const safe = (url, host) => (String(url).startsWith(`https://${host}/`) && /^[\w./:-]+$/.test(url) ? url : homeOf(host));

// { user, open, review, state, what, passed, comments, approved, url }; { fault: 'login' }
// when GitLab asks for a new login; null when the answer has no numbers.
// review: asked of the user and not approved by them yet. state and passed: as in
// github.js, and 'conflict'. comments: threads of the user's own still open.
function parse(out, host = hostOf()) {
  try {
    const { currentUser: me } = JSON.parse(out).data;
    if (!me) return { fault: 'login' };
    const mine = me.mine.nodes.filter(Boolean).map((m) => ({
      what: `${m.project.name} !${m.iid}`,
      url: m.webUrl,
      state: m.conflicts ? 'conflict' : stateOf(m.headPipeline),
      comments: Math.max(0, (m.resolvableDiscussionsCount || 0) - (m.resolvedDiscussionsCount || 0)),
      approved: m.approved,
      passed: stateOf(m.headPipeline) === 'ok',
    }));
    const asked = me.review.nodes.filter(Boolean);
    const waiting = asked.filter((m) => !m.approvedBy.nodes.some((u) => u.username === me.username));
    const alarm = ['fail', 'conflict', 'run'].map((s) => mine.find((m) => m.state === s)).find(Boolean);
    const passed = mine.filter((m) => m.passed).length;
    const open = me.mine.count;
    const talk = mine.find((m) => m.comments);
    const link = [alarm && alarm.state !== 'run' && alarm, waiting[0] && { url: waiting[0].webUrl }, talk, alarm, mine[0]].find(Boolean);
    return {
      user: me.username,
      open,
      review: me.review.count - (asked.length - waiting.length),
      state: alarm ? alarm.state : !open || !passed ? '' : passed === open ? 'ok' : 'part',
      what: alarm ? alarm.what : '',
      passed,
      comments: mine.reduce((n, m) => n + m.comments, 0),
      approved: mine.filter((m) => m.approved).length,
      url: link ? safe(link.url, host) : homeOf(host),
    };
  } catch {
    return /invalid[ _]token|unauthorized/i.test(out || '') ? { fault: 'login' } : null;
  }
}

const dayOf = (t) => { // local date, as 2026-12-23
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const back = (now, days) => { // noon, so that a clock change skips no day
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - days, 12).getTime();
};

// The weeks from Sunday to today: [[0, 3, ...], ...], the last one up to today.
function weeksOf(days, now) {
  const last = new Date(now).getDay();
  return Array.from({ length: WEEKS }, (_, w) => Array.from({ length: w === WEEKS - 1 ? last + 1 : 7 }, (__, d) => days.get(dayOf(back(now, (WEEKS - 1 - w) * 7 + last - d))) || 0));
}

const pasts = new Map(); // server -> { user, days: date -> how much happened, until: when it was read, 0 for never }

// Adds what happened since the last reading; the first one reads all the weeks.
async function readDays(glab, host, past, now, env) {
  const from = past.until ? back(past.until, 1) : back(now, WEEKS * 7);
  const since = new Date(from - 2 * DAY).toISOString().slice(0, 10); // GitLab leaves out this day itself
  const out = await run(glab, ['api', '--paginate', '--output', 'ndjson', '--hostname', host, `events?per_page=100&after=${since}`], 60e3, { env });
  if (out === null) return;
  try {
    const got = new Map();
    for (const line of out.split('\n').filter((l) => l.trim())) {
      const day = dayOf(JSON.parse(line).created_at);
      got.set(day, (got.get(day) || 0) + 1);
    }
    for (let t = from; dayOf(t) <= dayOf(now); t = back(t, -1)) past.days.set(dayOf(t), got.get(dayOf(t)) || 0);
    past.until = now;
  } catch {
    // the squares stay as they were
  }
}

// The numbers do not wait for the squares, which take longer: weeks holds those
// known so far, or null, and more resolves to them once they are read.
async function read(host) {
  const now = Date.now();
  const glab = find(PLACES, 'glab');
  if (!pasts.has(host)) pasts.set(host, { user: '', days: new Map(), until: 0, reading: null });
  const past = pasts.get(host);
  const own = await ownsToken(glab, host);
  if (own === null) return whyNot(glab, ['config', 'get', 'user', '--host', host], TOKENS);
  const env = own ? {} : Object.fromEntries(TOKENS.map((name) => [name, undefined]));
  const drop = () => {
    past.days.clear();
    past.until = 0;
  };
  const days = () => {
    past.reading = past.reading || readDays(glab, host, past, now, env).finally(() => { past.reading = null; });
    return past.reading;
  };
  const weeks = () => (past.until && dayOf(past.until) === dayOf(now) ? weeksOf(past.days, now) : null); // a day not read is not an empty one
  let more = days();
  const ask = (query) => run(glab, ['api', 'graphql', '--hostname', host, '-f', `query=${query}`], 20e3, { anyExit: true, env });
  let out = await ask(QUERY);
  if (/"errors"[^]*includeArchived/.test(out || '')) out = await ask(QUERY.replaceAll('includeArchived:false,', '')); // an older GitLab
  const got = parse(out, host);
  if ((!got || got.fault) && !past.user) more.then(drop); // whose they are is not known
  if (!got) return whyNot(glab, ['config', 'get', 'user', '--host', host], own ? TOKENS : []);
  if (got.fault) return got;
  if (past.user && past.user !== got.user) { // another login: the days so far are not of this person
    await more;
    drop();
    more = days();
  }
  past.user = got.user;
  return { ...got, weeks: weeks(), more: more.then(weeks) };
}

module.exports = { read, parse, weeksOf, hostOf, homeOf };
