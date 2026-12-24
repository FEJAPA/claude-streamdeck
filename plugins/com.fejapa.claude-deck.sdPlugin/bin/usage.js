'use strict';
// Token usage from Claude Code transcripts (~/.claude/projects/**/*.jsonl) and
// plan limits from the answers to Claude's own usage tool in them, or from a
// snapshot file. Reads only; nothing leaves this machine.
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');

const PROJECTS_DIR = path.join(os.homedir(), '.claude', 'projects');
const HOUR = 3600e3;
const KEEP_MS = 8 * 24 * HOUR; // older messages are dropped
const WINDOW_MS = 5 * HOUR;
const ACTIVE_MS = 120e3; // a session written to this recently counts as active
const CHUNK = 4 * 1024 * 1024;
const NEWLINE = 0x0a;

const consumed = new Map(); // transcript path -> bytes already parsed
const entries = new Map(); // message id -> { ts, model, inp, out, cw, cr }
let activeSessions = 0;
const infos = new Map(); // transcript path -> what the session views show of it
const muted = new Set(); // transcripts of the task that updates the limits, which never alert
const TASK_MARK = '[claude-deck-limits]'; // in that task's prompt, see docs/limites-do-plano.md
const USAGE_TOOL = 'mcp__ccd_session_mgmt__get_usage';
const INTERRUPTED = '[Request interrupted by user';
let scanning = null;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

async function walk(dir, out) {
  let items;
  try {
    items = await fsp.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const it of items) {
    if (it.isDirectory()) {
      if (it.name !== 'tool-results') await walk(path.join(dir, it.name), out);
    } else if (it.name.endsWith('.jsonl')) {
      out.push(path.join(dir, it.name));
    }
  }
}

// The text of a message, without tool calls and results.
function saidBy(o) {
  const c = o && o.message && o.message.content;
  return typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n') : '';
}

// The app starts a scheduled run with this tag. Anywhere else, such as where
// the person asks for the task to be created, the mark is only talked about.
function isTaskPrompt(o) {
  const text = saidBy(o).trimStart();
  return text.startsWith('<scheduled-task ') && text.includes(TASK_MARK);
}

function info(file) {
  let i = infos.get(file);
  if (!i) {
    i = { model: '', ctx: 0, compacts: new Set(), compactedAt: 0, pending: new Map(), firstTs: 0, doneAt: 0, ended: false };
    if (file) infos.set(file, i);
  }
  return i;
}

const parse = (line) => {
  try {
    return JSON.parse(line.toString('utf8'));
  } catch {
    return null;
  }
};

// The plan limits in the answer to a call of the usage tool. The newest answer
// in any session wins, so the task that asks for them has no file to write.
let reported = null; // { root, mtimeMs }
function keepReported(o, id) {
  const at = Date.parse(o && o.timestamp);
  if (!(at > (reported ? reported.mtimeMs : 0))) return;
  const content = o.message && o.message.content;
  const result = Array.isArray(content) ? content.find((b) => b && b.type === 'tool_result' && b.tool_use_id === id) : null;
  if (!result || result.is_error) return;
  const text = Array.isArray(result.content) ? result.content.map((b) => (b && b.text) || '').join('') : String(result.content || '');
  const plan = (parse(text) || {}).plan;
  if (plan && plan.status === 'ok' && Array.isArray(plan.windows)) reported = { root: plan, mtimeMs: at };
}

// Compactions and tool calls that have no result yet.
function follow(line, i) {
  if (line.indexOf('"tool_result"') >= 0) {
    for (const [id, p] of i.pending) {
      if (line.indexOf(id) < 0) continue;
      i.pending.delete(id);
      if (p.name === 'StructuredOutput') i.ended = true; // how a workflow agent answers
      if (p.name === USAGE_TOOL) keepReported(parse(line), id);
    }
  } else if (line.indexOf('"type":"user"') >= 0 && line.indexOf('"isMeta":true') >= 0) {
    i.ended = false; // a message from another agent puts it back to work
  } else if (line.indexOf('"type":"user"') >= 0) {
    // A new prompt: calls left open by an interrupted turn will get no result,
    // and the last reply was read. Being interrupted is written the same way.
    i.pending.clear();
    i.ended = line.indexOf(INTERRUPTED) >= 0 && saidBy(parse(line)).startsWith(INTERRUPTED);
    i.doneAt = 0;
  }
  if (line.indexOf('"subtype":"compact_boundary"') < 0) return;
  const o = parse(line);
  if (!o || o.type !== 'system') return;
  i.compacts.add(o.uuid);
  i.compactedAt = Date.parse(o.timestamp) || 0;
  i.ctx = num(o.compactMetadata && o.compactMetadata.postTokens);
}

// One assistant message is written as several lines (one per content block)
// and is copied into new files on resume, so the message id is the key and
// the last line seen wins.
function ingest(line, cutoff, file) {
  if (line.indexOf('"type":"user"') >= 0 && line.indexOf(TASK_MARK) >= 0 && isTaskPrompt(parse(line))) muted.add(file);
  const i = info(file);
  follow(line, i);
  if (line.indexOf('"usage"') < 0 || line.indexOf('"assistant"') < 0) return;
  const o = parse(line);
  const m = o && o.type === 'assistant' ? o.message : null;
  if (!m || !m.usage || !m.id) return;
  const ts = Date.parse(o.timestamp);
  const model = typeof m.model === 'string' ? m.model : '';
  if (!(ts >= cutoff) || !model || model[0] === '<') return;
  const isMain = path.dirname(path.dirname(file)) === PROJECTS_DIR && !o.isSidechain;
  const u = m.usage;
  if (isMain || path.basename(file).startsWith('agent-')) {
    i.model = model;
    i.firstTs = i.firstTs || ts;
    i.ctx = num(u.input_tokens) + num(u.cache_creation_input_tokens) + num(u.cache_read_input_tokens);
    for (const b of Array.isArray(m.content) ? m.content : []) {
      if (!b || b.type !== 'tool_use') continue;
      i.ended = false;
      const input = b.input || {};
      i.pending.set(b.id, { name: String(b.name), command: String(input.command || ''), file: String(input.file_path || ''), ts });
    }
    if (m.stop_reason === 'end_turn') {
      i.pending.clear();
      i.ended = true;
      i.doneAt = ts;
    }
  }
  entries.set(m.id, {
    ts,
    model,
    inp: num(u.input_tokens),
    out: num(u.output_tokens),
    cw: num(u.cache_creation_input_tokens),
    cr: num(u.cache_read_input_tokens),
  });
}

// Gives every whole line after pos to onLine and returns where the last ended.
async function readLines(file, pos, onLine) {
  const { size } = await fsp.stat(file);
  const fh = await fsp.open(file, 'r');
  try {
    let carry = Buffer.alloc(0);
    while (pos < size) {
      const len = Math.min(CHUNK, size - pos);
      const { bytesRead, buffer } = await fh.read(Buffer.allocUnsafe(len), 0, len, pos);
      if (!bytesRead) break;
      pos += bytesRead;
      const chunk = buffer.subarray(0, bytesRead);
      const buf = carry.length ? Buffer.concat([carry, chunk]) : chunk;
      let start = 0;
      let nl;
      while ((nl = buf.indexOf(NEWLINE, start)) >= 0) {
        onLine(buf.subarray(start, nl));
        start = nl + 1;
      }
      carry = buf.subarray(start);
    }
    return pos - carry.length;
  } finally {
    await fh.close();
  }
}

// Transcripts are append-only, so only the bytes after the last parsed
// newline are read.
async function readNew(file, cutoff) {
  const { size } = await fsp.stat(file);
  let pos = consumed.get(file) || 0;
  if (size < pos) pos = 0; // file was rewritten
  if (size === pos) return;
  consumed.set(file, await readLines(file, pos, (line) => ingest(line, cutoff, file)));
}

// Reads what is new in one transcript. One read of a file at a time: the
// full scan and the session views both come here.
const reading = new Map();
async function track(file, cutoff = Date.now() - KEEP_MS) {
  const before = reading.get(file) || Promise.resolve();
  const job = before.then(() => readNew(file, cutoff));
  const done = job.catch(() => {});
  reading.set(file, done);
  try {
    await job;
  } finally {
    if (reading.get(file) === done) reading.delete(file);
  }
}

function sessionKey(file) {
  const rel = path.relative(PROJECTS_DIR, file).split(path.sep);
  return `${rel[0]}/${(rel[1] || '').replace(/\.jsonl$/, '')}`;
}

function scan(now = Date.now()) {
  if (scanning) return scanning;
  scanning = (async () => {
    const cutoff = now - KEEP_MS;
    const list = [];
    await walk(PROJECTS_DIR, list);
    const active = new Set();
    for (const file of list) {
      let st;
      try {
        st = await fsp.stat(file);
      } catch {
        continue;
      }
      if (st.mtimeMs < cutoff) continue;
      if (now - st.mtimeMs < ACTIVE_MS) active.add(sessionKey(file));
      try {
        await track(file, cutoff);
      } catch {
        // unreadable right now; retried on the next scan
      }
    }
    for (const [id, e] of entries) if (e.ts < cutoff) entries.delete(id);
    activeSessions = active.size;
  })().finally(() => {
    scanning = null;
  });
  return scanning;
}

function bucket() {
  return { inp: 0, out: 0, cw: 0, cr: 0, total: 0, msgs: 0 };
}

function add(b, e) {
  b.inp += e.inp;
  b.out += e.out;
  b.cw += e.cw;
  b.cr += e.cr;
  b.total += e.inp + e.out + e.cw + e.cr;
  b.msgs += 1;
}

// 'claude-fable-5-2' -> 'Fable'
function modelName(id) {
  const part = id.split('-').find((p) => /^[a-z]+$/i.test(p) && p.toLowerCase() !== 'claude');
  return part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : id;
}

// officialEnd: reset time of the plan's 5-hour window as last reported. Once
// it has passed, or without it, the window is estimated from the first message
// after that reset or after the previous window.
function summarize(now = Date.now(), officialEnd = 0) {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const dayStart = day.getTime();
  const weekStart = now - 7 * 24 * HOUR;
  const sorted = [...entries.values()].sort((a, b) => a.ts - b.ts);

  let blockStart = 0;
  for (const e of sorted) if (e.ts >= officialEnd && e.ts >= blockStart + WINDOW_MS) blockStart = e.ts;
  let winStart = Infinity;
  let winEnd = 0;
  if (officialEnd > now) {
    winEnd = officialEnd;
    winStart = officialEnd - WINDOW_MS;
  } else if (blockStart && now < blockStart + WINDOW_MS) {
    winStart = blockStart;
    winEnd = blockStart + WINDOW_MS;
  }

  const today = bucket();
  const window = bucket();
  const week = bucket();
  const perModel = new Map();
  for (const e of sorted) {
    if (e.ts >= weekStart) add(week, e);
    if (e.ts >= winStart) add(window, e);
    if (e.ts >= dayStart) {
      add(today, e);
      const name = modelName(e.model);
      perModel.set(name, (perModel.get(name) || 0) + e.inp + e.out + e.cw + e.cr);
    }
  }
  window.endsAt = winEnd;
  const models = [...perModel]
    .map(([name, total]) => ({ name, total, share: today.total ? (100 * total) / today.total : 0 }))
    .sort((a, b) => b.total - a.total);
  return { today, window, week, models, activeSessions };
}

// Snapshot of the plan limits as the Claude app reports them:
// { windows: [{ label, percentUsed, resetsAt, at }] }, bare or nested under "plan".
// Each window was read at its own "at", or else at the file's mtime. A file
// caught half written keeps the last good snapshot, which goes on ageing. Of the
// file and the last answer in a session, the newest reading of each window wins.
let lastSnapshot = null; // { root, mtimeMs }
function readLimits(file, now = Date.now()) {
  try {
    const { mtimeMs } = fs.statSync(file);
    const j = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const root = Array.isArray(j.windows) ? j : j.plan;
    if (root && Array.isArray(root.windows)) lastSnapshot = { root, mtimeMs };
  } catch (e) {
    if (e.code === 'ENOENT') lastSnapshot = null;
  }
  const sources = [lastSnapshot, reported].filter(Boolean).map((s) => windowsOf(s, now));
  if (!sources.length) return null;
  const newest = (name) => sources.map((s) => s[name]).reduce((a, b) => (!a || (b && b.ageMs < a.ageMs) ? b : a));
  return { five: newest('five'), week: newest('week'), model: newest('model') };
}

function windowsOf({ root, mtimeMs }, now) {
  const out = { five: null, week: null, model: null };
  for (const w of root.windows) {
    const label = String((w && w.label) || '');
    const given = w ? w.percentUsed : null;
    const pct = Number(given);
    if (given === null || given === '' || !Number.isFinite(pct)) continue;
    const item = { pct: Math.max(0, Math.min(100, pct)), resetsAt: Date.parse(w.resetsAt) || 0, ageMs: now - (Date.parse(w.at) || mtimeMs) };
    if (/5.?h/i.test(label)) out.five = item;
    else if (!/week/i.test(label)) continue;
    else {
      // What is left of 'Weekly · Fable' or 'Current week (Fable only)' names the model.
      const name = label.replace(/\b(current|week(ly)?|limit|only)\b/gi, ' ').replace(/[^\p{L}\p{N}.]+/gu, ' ').trim();
      if (!name || /\ball\b/i.test(name)) out.week = item;
      else if (!out.model || pct > out.model.pct) out.model = { ...item, name };
    }
  }
  return out;
}

const isMuted = (file) => muted.has(file);

module.exports = { PROJECTS_DIR, TASK_MARK, walk, parse, isTaskPrompt, readLines, scan, track, info, isMuted, summarize, readLimits, modelName };
