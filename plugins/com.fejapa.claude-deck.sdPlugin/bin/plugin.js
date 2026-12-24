'use strict';
// Claude on the Stream Deck: plan limits, tokens, how it is used over weeks,
// Clawd, and the open Claude Code sessions with their agents. Reads local files
// only (see usage.js, stats.js and sessions.js); the one connection it makes is to the Stream Deck app.
const os = require('node:os');
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { launch, startMenuApp } = require('./lib/system');
const usage = require('./usage');
const sessions = require('./sessions');
const stats = require('./stats');
const faces = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.claude-deck.');
const { keys, log, draw, drawKinds, hasKind } = deck;

// Another way to give the limits, see docs/limites-do-plano.md.
const LIMITS_FILE = process.env.CLAUDE_DECK_LIMITS || path.join(os.homedir(), '.claude-deck', 'limits.json');
const TOKEN_VIEWS = ['today', 'window', 'week', 'models'];
const PHRASES = ['oi!', 'bora!', 'e aí?', 'foco!', 'café?'];
const REFRESH_MS = 10e3;
const SESSIONS_MS = 2e3;
const USAGE_OLD_MS = 5 * 60e3; // read before the keys were hidden: not shown as today's
const STATS_MS = 60e3;
const STATS_OLD_MS = 10 * 60e3; // unread for this long, the numbers are too old
const FRAME_MS = 600;
const SPRITE_MS = 300;
const POKE_MS = 2400;
const COMBO_MS = 1200; // presses closer than this count as one combo
const SLEEP_MS = 5 * 60e3; // idle this long and Clawd falls asleep
const AWAY_MS = 10e3; // sessions not read for this long: the keys were hidden

const used = { report: null, progress: 0, at: 0, readAt: 0, failed: false, period: 0 }; // for the 'stats' keys; period: index into stats.PERIODS
let summary = null;
let summaryAt = 0;
let limits = null;
let frame = 0;
let frameTimer = null;
let spriteFrame = 0;
let spriteTimer = null;
let pokedUntil = 0;
let pokes = 0; // presses in the current combo
let lastPoke = 0;
let phrase = PHRASES[0];
let idleSince = 0; // when the last active session went quiet; 0 while one is active

// What the 'session' keys show: every session, one session (its context and
// agents), or the agents running in all of them ('crew').
let open = []; // sessions.read()
const view = { mode: 'list', id: '', page: 0, flipped: new Set() };
const startedAt = Date.now();
const seen = new Map(); // session id -> doneAt of its last reply already noticed

const busyCount = () => open.filter((s) => s.state === 'busy').length;
const waiting = () => open.find((s) => s.state === 'waiting');
const running = () => open.flatMap((s) => s.agents.filter((a) => a.running));
// Sessions with a reply not noticed yet, the latest first.
const unseen = () => open.filter((s) => s.state === 'idle' && s.doneAt > (seen.get(s.id) || startedAt)).sort((a, b) => b.doneAt - a.doneAt);
const alertState = () => (waiting() ? 'waiting' : unseen().length ? 'done' : busyCount() ? 'busy' : 'idle');

function mood(now) {
  if (!limits) return 'calm';
  const live = [limits.five, limits.week, limits.model].filter((w) => w && !(w.resetsAt && w.resetsAt <= now));
  const max = Math.round(Math.max(0, ...live.map((w) => w.pct))); // as the keys show it
  return max >= 85 ? 'panic' : max >= 60 ? 'tense' : 'calm';
}

function clawdFace(now) {
  const n = busyCount();
  const poked = now < pokedUntil;
  const dizzy = poked && pokes >= 4;
  const asleep = !poked && !!summary && alertState() !== 'waiting' && !n && !running().length && idleSince > 0 && now - idleSince > SLEEP_MS;
  let caption = n ? `${n} ativa${n > 1 ? 's' : ''}` : waiting() ? 'te espera' : 'ocioso';
  if (poked) caption = dizzy ? 'eita!' : phrase;
  else if (!summary) caption = '...';
  else if (asleep) caption = 'zzz';
  return faces.clawdKey({ mood: mood(now), active: n > 0, frame, caption, jump: poked && !dizzy, pose: dizzy ? 'dizzy' : asleep ? 'sleep' : '' });
}

function face({ kind, settings, page }, now, context) {
  if (now - summaryAt > USAGE_OLD_MS) summary = null;
  const left = !!settings.left;
  switch (kind) {
    case 'limit5h':
      return faces.limitKey('5H', limits && limits.five, now, left);
    case 'limitweek':
      return faces.limitKey('SEMANA', limits && limits.week, now, left);
    case 'limitmodel': {
      const w = limits && limits.model;
      return faces.limitKey(w ? w.name.toUpperCase() : 'MODELO', w, now, left);
    }
    case 'tokens':
      return faces.tokensKey(TOKEN_VIEWS.includes(settings.view) ? settings.view : TOKEN_VIEWS[0], summary, now, !!settings.detail);
    case 'stats':
      return faces.statsKey(statsView(settings), used.report, stats.PERIODS[used.period], { page, progress: used.progress, failed: used.failed, stale: used.failed && !!used.report && now - used.readAt > STATS_OLD_MS });
    case 'clawd':
      return clawdFace(now);
    case 'alert':
      return faces.alertKey(alertState(), frame, { count: busyCount(), caption: (waiting() || {}).reason });
    case 'session':
      return sessionFace(context, now);
    case 'crew':
      return faces.crewKey(running().length, spriteFrame, view.mode === 'crew');
    default:
      return null;
  }
}

// The session keys in reading order.
function slots() {
  return [...keys].filter(([, k]) => k.kind === 'session').sort(([, a], [, b]) => a.at.row - b.at.row || a.at.column - b.at.column).map(([context]) => context);
}

// What each session key shows now. When the items do not fit, the last key
// turns the page. Fewer than 4 keys leave the context out; the views need 3.
function layout() {
  const n = slots().length;
  const picked = view.mode === 'session' && open.find((s) => s.id === view.id);
  if (view.mode === 'session' && !picked) Object.assign(view, { mode: 'list', page: 0 });
  let head = [];
  let items;
  if (view.mode === 'list') items = open.map((session) => ({ session }));
  else if (view.mode === 'crew') {
    head = [{ nav: 'back' }];
    items = running().map((agent) => ({ agent }));
  } else {
    head = n < 4 ? [{ nav: 'back' }] : [{ nav: 'back' }, { context: picked }];
    items = picked.agents.map((agent) => ({ agent }));
  }
  if (!items.length) items = [{ empty: view.mode === 'list' ? 'nenhuma sessão' : view.mode === 'crew' ? 'nenhum agente' : 'sem agentes' }];
  const room = Math.max(1, n - head.length);
  if (items.length <= room) {
    view.page = 0;
    return [...head, ...items];
  }
  const per = Math.max(1, room - 1);
  const pages = Math.ceil(items.length / per);
  view.page %= pages;
  const shown = items.slice(view.page * per, (view.page + 1) * per);
  while (shown.length < per) shown.push({ empty: '' });
  return [...head, ...shown, { nav: 'more', label: `${view.page + 1} de ${pages}` }];
}

function sessionFace(context, now) {
  const it = layout()[slots().indexOf(context)] || { empty: '' };
  if (it.session) return faces.sessionKey(it.session, spriteFrame);
  if (it.context) return faces.contextKey(it.context, now);
  if (it.agent) return faces.agentKey(it.agent, spriteFrame, now, view.flipped.has(it.agent.id));
  if (it.nav) return faces.navKey(it.nav, it.label || 'voltar');
  return faces.emptyKey(it.empty);
}

// Opens the session in the Claude app, or just the app for a session started
// in a terminal, which has no page there. Nothing is approved from here: the
// answer is given in the app.
function openSession(context, s) {
  if (s) seen.set(s.id, s.doneAt);
  deck.report(context, s && s.host ? launch(`claude://code/continue?session=${s.host}`) : startMenuApp('Claude').then((app) => launch(app)));
}

function go(mode, id = '') {
  Object.assign(view, { mode, id, page: 0 });
  view.flipped.clear();
}

function pressSession(context, it) {
  if (!it || 'empty' in it) return;
  if (it.nav === 'back') go('list');
  else if (it.nav) view.page += 1;
  else if (it.context) openSession(context, it.context);
  else if (it.agent) {
    if (!view.flipped.delete(it.agent.id)) view.flipped.add(it.agent.id);
  } else if (it.session.state === 'waiting' || slots().length < 3) openSession(context, it.session); // straight to what it asks
  else go('session', it.session.id);
  drawKinds('session', 'crew', 'alert');
}

function pokeClawd() {
  const now = Date.now();
  pokes = now - lastPoke < COMBO_MS ? pokes + 1 : 1;
  lastPoke = now;
  if (pokes < 4) phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)];
  pokedUntil = now + POKE_MS;
  syncAnimation();
  drawKinds('clawd');
  refresh();
}

const statsView = (settings) => (faces.STATS_VIEWS.includes(settings.view) ? settings.view : 'projects');

function statsTick() {
  if (!hasKind('stats') || Date.now() - used.at < STATS_MS) return;
  used.at = Date.now();
  stats.ask((news) => {
    Object.assign(used, { failed: false }, news, news.report ? { readAt: Date.now() } : {});
    drawKinds('stats');
  }, (why) => {
    log(`stats failed: ${why}`);
    used.failed = true;
    drawKinds('stats');
  });
}

// The lists turn their page; any other key changes the period of them all.
function pressStats(key) {
  if (['projects', 'tools'].includes(statsView(key.settings))) key.page = (key.page || 0) + 1;
  else {
    used.period = (used.period + 1) % stats.PERIODS.length;
    for (const k of keys.values()) k.page = 0;
  }
  drawKinds('stats');
}

function press(context, key) {
  if (key.kind === 'session') pressSession(context, key.pressed);
  else if (key.kind === 'crew') {
    go(view.mode === 'crew' ? 'list' : 'crew');
    drawKinds('session', 'crew');
  } else if (key.kind === 'clawd') pokeClawd();
  else if (key.kind === 'stats') pressStats(key);
  else if (key.kind === 'alert') {
    openSession(context, waiting() || unseen()[0]); // the one that asks, else the one that just finished
    syncAnimation();
    draw(context);
  } else deck.flip(context, key.kind === 'tokens' ? 'detail' : 'left');
}

let polling = false;
let polledAt = 0;
async function sessionTick() {
  if (polling || !hasKind('session', 'crew', 'alert', 'clawd')) return;
  polling = true;
  try {
    open = await sessions.read();
    const now = Date.now();
    if (now - polledAt > AWAY_MS) idleSince = 0;
    if (busyCount()) idleSince = 0;
    else if (!idleSince) idleSince = now - polledAt > AWAY_MS ? Math.max(0, ...open.map((s) => s.since)) || now : now;
    polledAt = now;
    syncAnimation();
    drawKinds('session', 'crew', 'alert', 'clawd');
  } catch (e) {
    log(`sessions failed: ${e && e.stack ? e.stack : e}`);
  } finally {
    polling = false;
  }
}

async function refresh() {
  if (!keys.size) return;
  try {
    limits = usage.readLimits(LIMITS_FILE);
    drawKinds('limit5h', 'limitweek', 'limitmodel'); // the first scan takes a while
    await usage.scan();
    limits = usage.readLimits(LIMITS_FILE); // the scan may have found newer ones
    summary = usage.summarize(Date.now(), limits && limits.five ? limits.five.resetsAt : 0);
    summaryAt = Date.now();
  } catch (e) {
    log(`refresh failed: ${e && e.stack ? e.stack : e}`);
  }
  syncAnimation();
  deck.drawAll();
}

// The characters move only while something goes on, and only when on screen.
function syncAnimation() {
  const lively = (open.some((s) => s.state !== 'idle') || running().length > 0) && hasKind('session', 'crew');
  if (lively && !spriteTimer) {
    spriteTimer = setInterval(() => {
      spriteFrame += 1;
      drawKinds('session', 'crew');
    }, SPRITE_MS);
  } else if (!lively && spriteTimer) {
    clearInterval(spriteTimer);
    spriteTimer = null;
  }
  const moving = busyCount() > 0 || Date.now() < pokedUntil;
  const want = (moving && hasKind('clawd')) || (alertState() !== 'idle' && hasKind('alert'));
  if (want && !frameTimer) {
    frameTimer = setInterval(() => {
      frame += 1;
      syncAnimation();
      drawKinds('clawd', 'alert');
    }, FRAME_MS);
  } else if (!want && frameTimer) {
    clearInterval(frameTimer);
    frameTimer = null;
    frame = 0;
  }
}

deck.run({
  face: (key, now, context) => faces.framed(face(key, now, context) || '', key.kind),
  appear() {
    refresh();
    sessionTick();
    statsTick();
    drawKinds('session'); // each new key shifts what the others show
  },
  disappear() {
    if (!hasKind('session')) go('list');
    else drawKinds('session');
    syncAnimation();
  },
  holds: ['session'],
  // The item is taken now, so a list that moves under the finger does not matter.
  down(context, key) {
    if (key.kind === 'session') key.pressed = layout()[slots().indexOf(context)];
  },
  press,
  hold(context, key) {
    if (key.pressed && key.pressed.session) openSession(context, key.pressed.session);
  },
});
setInterval(refresh, REFRESH_MS);
setInterval(sessionTick, SESSIONS_MS);
setInterval(statsTick, REFRESH_MS);
