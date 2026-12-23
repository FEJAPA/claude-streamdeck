'use strict';
// Open Claude Code sessions and their subagents, read from the files Claude
// Code keeps in ~/.claude. Reads only.
const fsp = require('node:fs').promises;
const os = require('node:os');
const path = require('node:path');
const usage = require('./usage');
const system = require('./lib/system');

const DIR = path.join(os.homedir(), '.claude', 'sessions');
const RECENT_MS = 10 * 60e3; // an unfinished agent silent for longer is taken as gone
const RESUMED_MS = 5000;
const SHOW_MS = 60 * 60e3; // finished agents are listed this long
const MAX_AGENTS = 12;
const HOLD_MS = 2000;
const HOLD_SEEN_MS = 5000; // the poll has gaps, so one sighting lasts this long
const HOLD_GAP_MS = 300; // longer than one poll of the mod
const PARENTS_MS = 4000;
const KEEP_MS = 10e3; // a file caught half written keeps its last reading this long
const START_MS = 10 * 60e3; // how often a session's process is checked again
const START_SLACK = 2e7; // 2 s in file time units
const ASKING = { AskUserQuestion: 'pergunta', ExitPlanMode: 'plano' };
const REASONS = { 'permission prompt': 'aprovar?', 'input needed': 'pergunta', 'sandbox request': 'aprovar?' };
// Commands the Blast Radius mod holds until the person presses Proceed.
const RISKY = /\brm\b[^;&|\n]*\s-{1,2}\w*[rf]|\bgit\b[^;&|]*\s(reset\s+[^;&|]*--hard|clean\b|push\s+[^;&|]*(--force|-f\b|\s\+)|(checkout|restore)\b[^;&|]*\s\.(?=[\s)]|$))|\b(remove-item|rmdir|rd|ri|del|erase)\b|migrate\b|alembic\s+upgrade/i;

const files = new Map(); // session id and folder -> transcript path

async function transcript(id, cwd) {
  const key = `${id} ${cwd}`;
  try {
    await fsp.access(files.get(key) || '');
    return files.get(key);
  } catch {
    files.delete(key); // new, or moved
  }
  const names = [String(cwd || '').replace(/[^a-zA-Z0-9]/g, '-')];
  try {
    names.push(...(await fsp.readdir(usage.PROJECTS_DIR)));
  } catch {
    // no transcripts yet
  }
  // A project that moved leaves an old copy behind.
  let best = null;
  for (const name of names) {
    const file = path.join(usage.PROJECTS_DIR, name, `${id}.jsonl`);
    try {
      const { mtimeMs } = await fsp.stat(file);
      if (!best || mtimeMs > best.mtimeMs) best = { file, mtimeMs };
    } catch {
      // not in this folder
    }
  }
  if (!best) return null;
  files.set(key, best.file);
  return best.file;
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

// A file left by a crash may name a pid that is another program now, so the
// time the process began must match. Checked aside: until then it is trusted.
const starts = new Map(); // pid and start -> { at, ok }
function sameProcess(s, now) {
  if (!alive(s.pid)) return false;
  const want = Number(s.procStart);
  if (!want) return true;
  const key = `${s.pid} ${want}`;
  const seen = starts.get(key) || { at: -Infinity, ok: true };
  if (now - seen.at > START_MS) {
    seen.at = now;
    starts.set(key, seen);
    system.startOf(s.pid).then((began) => {
      seen.ok = !began || Math.abs(began - want) < START_SLACK;
    });
  }
  return seen.ok;
}

async function findMeta(dir, out) {
  let items;
  try {
    items = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const it of items) {
    if (it.isDirectory()) await findMeta(path.join(dir, it.name), out);
    else if (it.name.endsWith('.meta.json')) out.push(path.join(dir, it.name));
  }
  return out;
}

const agentCache = new Map(); // meta file -> { mtimeMs, size, final, at, agent }

// bornAt: when the session's process began; an agent silent since before is dead.
async function readAgent(metaFile, bornAt, now) {
  const file = metaFile.replace(/\.meta\.json$/, '.jsonl');
  const old = agentCache.get(metaFile);
  const listed = (a) => (a.running || now - a.endedAt <= SHOW_MS ? a : null);
  try {
    const st = await fsp.stat(file);
    const dead = st.mtimeMs < bornAt;
    if (dead && now - st.mtimeMs > SHOW_MS) return null;
    if (old && old.final && old.mtimeMs === st.mtimeMs && old.size === st.size) return listed(old.agent);
    const meta = JSON.parse(await fsp.readFile(metaFile, 'utf8'));
    // An agent that gets a new message works on after it was marked finished.
    const over = meta.finished && st.mtimeMs - (await fsp.stat(metaFile)).mtimeMs < RESUMED_MS;
    await usage.track(file);
    const info = usage.info(file);
    const agent = {
      id: path.basename(file, '.jsonl'),
      name: String(meta.description || meta.agentType || 'agente'),
      type: String(meta.agentType || ''),
      model: info.model || String(meta.model || ''),
      ctx: info.ctx,
      tool: [...info.pending.values()].map((p) => p.name).pop() || '',
      startedAt: info.firstTs || st.birthtimeMs,
      endedAt: st.mtimeMs,
      running: !dead && !over && !info.ended && (info.pending.size > 0 || now - st.mtimeMs < RECENT_MS),
      pending: info.pending,
    };
    agentCache.set(metaFile, { mtimeMs: st.mtimeMs, size: st.size, final: dead || over || info.ended, at: now, agent });
    return listed(agent);
  } catch {
    return old && now - old.at < KEEP_MS ? listed(old.agent) : null; // being written right now
  }
}

// Which processes hold a command: Blast Radius waits by running one short
// sleep.exe after another, so the ids change; a plain sleep keeps its id.
// Resolves to the ids of the parents, or null when nothing is held.
let lastParents = { at: 0, ids: [] };
let holding = null; // the check of this read, shared by all sessions
async function findHolders(now) {
  const before = await system.pids('sleep.exe');
  if (!before.length) return null;
  await new Promise((r) => setTimeout(r, HOLD_GAP_MS));
  const after = await system.pids('sleep.exe');
  if (!after.some((p) => !before.includes(p)) || !before.some((p) => !after.includes(p))) return null;
  if (now - lastParents.at > PARENTS_MS) {
    // Asked between two sleeps, there is none to see: once more.
    const ids = (await system.parents('sleep.exe')) || [];
    lastParents = { at: now, ids: ids.length ? ids : await system.parents('sleep.exe') };
    if (!lastParents.ids.length) lastParents.at = 0;
  }
  return lastParents.ids;
}

// What a call wants to do, as the key shows it.
function describe(p) {
  // "cd /a/b && rm x" becomes "b> rm x": room for what is asked, and where.
  if (p.command) {
    return p.command.replace(/\s+/g, ' ').trim()
      .replace(/^cd (?:"([^"]*)"|'([^']*)'|([^\s;&|]+)) ?(?:&&|;) ?(?=\S)/, (_, a, b, c) => `${path.basename(a || b || c || '')}> `);
  }
  return `${p.name.split('__').pop()} ${path.basename(p.file || '')}`.trim();
}

const WORKERS = /^(Agent|Task|TaskOutput|Workflow)$/; // open for as long as the agents run

// Why the session is waiting for the person, and for what; null when it is not.
async function waitReason(s, info, agents, now) {
  const calls = s.status === 'idle' ? [] : [...info.pending.values()].filter((p) => p.ts >= s.startedAt);
  for (const a of agents) if (a.running) calls.push(...a.pending.values());
  if (s.status === 'waiting') {
    const reason = REASONS[s.waitingFor] || 'te espera';
    const open = calls.filter((p) => !WORKERS.test(p.name));
    // With several calls open there is no telling which one asks.
    const ask = reason !== 'aprovar?' || !open.length ? '' : open.length === 1 ? describe(open[0]) : `1 de ${open.length} ações em curso`;
    return { reason, ask };
  }
  for (const p of calls) {
    if (ASKING[p.name]) return { reason: ASKING[p.name], ask: '' };
    if (!/^(Bash|PowerShell)$/.test(p.name) || now - p.ts < HOLD_MS || !RISKY.test(p.command)) continue;
    holding = holding || findHolders(now);
    const holders = await holding;
    // The mod's sleeps are started by the session itself, those of a script
    // by its shell. Without an answer any session may be the one.
    if (holders && (holders.includes(s.pid) || !holders.length)) p.heldAt = now;
    if (now - (p.heldAt || 0) < HOLD_SEEN_MS) return { reason: 'confirmar?', ask: describe(p) };
  }
  return null;
}

async function readSession(file, now) {
  const s = JSON.parse(await fsp.readFile(file, 'utf8'));
  if (!s.sessionId || !sameProcess(s, now)) return null;
  const log = await transcript(s.sessionId, s.cwd);
  if (log) await usage.track(log);
  if (log && usage.isMuted(log)) return null; // the task that updates the limits
  const info = usage.info(log);
  const metas = log ? await findMeta(path.join(log.replace(/\.jsonl$/, ''), 'subagents'), []) : [];
  const agents = (await Promise.all(metas.map((m) => readAgent(m, Number(s.startedAt) || 0, now)))).filter(Boolean);
  agents.sort((a, b) => b.running - a.running || b.startedAt - a.startedAt);
  const wait = await waitReason(s, info, agents, now);
  const live = agents.filter((a) => a.running).length;
  return {
    id: s.sessionId,
    host: s.hostSessionId || '',
    name: String(s.name || path.basename(s.cwd || '') || 'sessão'),
    state: wait ? 'waiting' : s.status === 'busy' ? 'busy' : 'idle',
    reason: wait ? wait.reason : '',
    ask: wait ? wait.ask : '',
    since: Number(s.statusUpdatedAt) || Number(s.startedAt) || 0,
    model: info.model,
    ctx: info.ctx,
    compacts: info.compacts.size,
    compactedAt: info.compactedAt,
    doneAt: info.doneAt,
    agents: agents.slice(0, Math.max(live, MAX_AGENTS)), // running ones come first
  };
}

// A failed reading of a file that still exists keeps the last one for a while.
const lastGood = new Map(); // file name -> { at, session }
async function readSafely(name, now) {
  try {
    const session = await readSession(path.join(DIR, name), now);
    lastGood.set(name, { at: now, session });
    return session;
  } catch (e) {
    const old = lastGood.get(name);
    const gone = e.code === 'ENOENT' && e.path === path.join(DIR, name);
    return old && !gone && now - old.at < KEEP_MS ? old.session : null;
  }
}

const RANK = { waiting: 0, busy: 1, idle: 2 };

async function read(now = Date.now()) {
  let names = [];
  try {
    names = (await fsp.readdir(DIR)).filter((n) => /^\d+\.json$/.test(n));
  } catch {
    return [];
  }
  holding = null;
  const list = await Promise.all(names.map((n) => readSafely(n, now)));
  return list.filter(Boolean).sort((a, b) => RANK[a.state] - RANK[b.state] || b.since - a.since);
}

module.exports = { read, RISKY };
