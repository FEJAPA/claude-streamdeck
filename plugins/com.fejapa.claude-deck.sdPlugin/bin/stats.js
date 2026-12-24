'use strict';
// How Claude is used over days and weeks: projects, tools, hours, lines
// written. Everything comes from the transcripts, which hold gigabytes, so a
// second thread reads them: all of it the first time, then only what is new.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const usage = require('./usage');

const NAMES_FILE = path.join(__dirname, '..', 'data', 'projects.json');
const PERIODS = [7, 30, 0]; // days; 0 is everything there is
const SLOT_MS = 5 * 60e3; // time in use is counted in slots with an answer in them
// Folders that usually only hold projects. data/projects.json adds to them:
// { "skip": ["folder"], "names": { "folder": "name to show" } }
const HOLDERS = ['documents', 'documentos', 'my documents', 'meus documentos', 'desktop', 'área de trabalho', 'downloads', 'onedrive', 'dropbox', 'google drive', 'source', 'src', 'repo', 'repos', 'repositories', 'repositórios', 'repositorios', 'project', 'projects', 'projeto', 'projetos', 'personal projects', 'my projects', 'meus projetos', 'dev', 'development', 'code', 'coding', 'git', 'github', 'gitlab', 'workspace', 'workspaces'];

const messages = new Map(); // message id -> { ts, tokens, project }
const calls = new Map(); // tool call id -> { ts, tool, added, removed, whole }
const files = new Map(); // transcript path -> { pos, project, muted }

const midnight = (ts) => new Date(ts).setHours(0, 0, 0, 0);
// So many days before a midnight; summer time makes some days 23 or 25 hours.
const daysBefore = (ts, n) => {
  const d = new Date(ts);
  return d.setDate(d.getDate() - n);
};

// { skip: folders that only hold projects, names: folder -> name to show }
function readNames(file = NAMES_FILE) {
  let j = null;
  try {
    j = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    // optional
  }
  const { skip, names } = j || {};
  const low = (s) => String(s).toLowerCase();
  return { skip: new Set([...HOLDERS, ...(Array.isArray(skip) ? skip : []).map(low)]), names: new Map(Object.entries(names || {}).map(([a, b]) => [low(a), String(b)])) };
}

// The project a folder belongs to: the first folder under the user's own that
// does not just hold projects. '' for a scratch folder, which has none.
function projectOf(cwd, { skip, names }, home = os.homedir()) {
  let dir = String(cwd || '').replace(/\//g, '\\');
  if (dir.toLowerCase() === home.toLowerCase() || dir.toLowerCase().startsWith(`${home.toLowerCase()}\\`)) dir = dir.slice(home.length);
  else dir = dir.replace(/^[a-z]:/i, '');
  const parts = dir.split('\\').filter(Boolean);
  if (/^appdata$/i.test(parts[0] || '')) return '';
  // A folder with a name of its own is a project; "OneDrive - Company" is not.
  const holds = (p) => !names.has(p) && skip.has(p.replace(/^onedrive - .*/, 'onedrive'));
  const name = parts.find((p) => !holds(p.toLowerCase()));
  if (!name || name[0] === '.') return 'Geral';
  return names.get(name.toLowerCase()) || name;
}

const TOOLS = [
  [/^(Bash|PowerShell)$/, 'Terminal'],
  [/^Read$/, 'Ler'],
  [/^(Edit|MultiEdit|NotebookEdit)$/, 'Editar'],
  [/^Write$/, 'Criar'],
  [/^(Grep|Glob)$/, 'Buscar'],
  [/^(Agent|Task)$/, 'Agentes'],
  [/^Web/, 'Web'],
  [/browser|chrome/i, 'Navegador'],
  [/computer-use/, 'Tela'],
  [/^mcp__ccd|^(ToolSearch|SendMessage|SendUserFile|SubagentHandback|TaskStop|Skill|AskUserQuestion)$/, 'Do app'],
];
const toolName = (name) => (TOOLS.find(([re]) => re.test(name)) || [0, String(name).split('__').pop()])[1];

const linesOf = (s) => (s ? String(s).split('\n') : []);
const countOf = (s) => linesOf(s).length - (String(s || '').endsWith('\n') ? 1 : 0);

// Lines an edit asks for, without those that stay the same around the change.
function changed(before, after) {
  const [a, b] = [linesOf(before), linesOf(after)];
  let from = 0;
  while (from < a.length && from < b.length && a[from] === b[from]) from += 1;
  let same = 0;
  while (same < a.length - from && same < b.length - from && a[a.length - 1 - same] === b[b.length - 1 - same]) same += 1;
  return { added: b.length - from - same, removed: a.length - from - same };
}

// whole: the lines of a file written in one go, which count once it is known
// that the file is new.
function asked(tool, input) {
  if (tool === 'Write') return { added: 0, removed: 0, whole: countOf(input.content) };
  if (tool === 'NotebookEdit') return { added: countOf(input.new_source), removed: 0 };
  const edits = tool === 'Edit' ? [input] : tool === 'MultiEdit' && Array.isArray(input.edits) ? input.edits : [];
  return edits.map((e) => changed(e && e.old_string, e && e.new_string)).reduce((x, y) => ({ added: x.added + y.added, removed: x.removed + y.removed }), { added: 0, removed: 0 });
}

const CREATED = 'File created successfully';

// What came of a call: one that failed changed nothing, and the difference
// Claude Code writes down is better than what was asked for. An agent's file
// has no differences, so a file it wrote over counts as nothing.
function settle(o) {
  const content = o && o.message && o.message.content;
  const result = (o && o.toolUseResult) || {};
  const patch = result.structuredPatch;
  for (const b of Array.isArray(content) ? content : []) {
    const call = b && b.type === 'tool_result' && calls.get(b.tool_use_id);
    if (!call) continue;
    if (b.is_error) Object.assign(call, { added: 0, removed: 0 });
    else if (Array.isArray(patch) && patch.length) {
      const rows = patch.flatMap((h) => (h && Array.isArray(h.lines) ? h.lines : []));
      Object.assign(call, { added: rows.filter((l) => l[0] === '+').length, removed: rows.filter((l) => l[0] === '-').length });
    } else if (call.whole && (result.type === 'create' || JSON.stringify(b.content || '').includes(CREATED))) call.added = call.whole;
  }
}

function take(line, file, names) {
  if (file.muted) return;
  const has = (s) => line.indexOf(s) >= 0;
  // Either mark can also stand inside the other kind of line.
  const o = has('"type":"assistant"') && has('"usage"') ? usage.parse(line) : null;
  if (o && o.type === 'assistant') return count(o, file, names);
  if (has('"type":"user"')) {
    if (has('"is_error":true') || has('"structuredPatch"') || has(CREATED)) settle(usage.parse(line));
    else if (has(usage.TASK_MARK) && usage.isTaskPrompt(usage.parse(line))) file.muted = true; // the plugin's own task is no use of Claude
  }
}

// An answer of Claude's: its tokens and the tools it called.
function count(o, file, names) {
  const m = o.message;
  const ts = Date.parse(o.timestamp);
  if (!m || !m.id || !m.usage || !ts || typeof m.model !== 'string' || m.model[0] === '<') return;
  file.project = projectOf(o.cwd, names) || file.project; // a scratch folder counts for where the session was
  const u = m.usage;
  const tokens = [u.input_tokens, u.output_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((sum, n) => sum + (Number(n) || 0), 0);
  // Copied into other files when a session is resumed, so the id is the key.
  messages.set(m.id, { ts, tokens, project: file.project });
  for (const b of Array.isArray(m.content) ? m.content : []) {
    if (b && b.type === 'tool_use' && !calls.has(b.id)) calls.set(b.id, { ts, tool: toolName(String(b.name)), ...asked(b.name, b.input || {}) });
  }
}

let named = ''; // the names the projects were counted under

async function scan(onProgress = () => {}, dir = usage.PROJECTS_DIR, names = readNames()) {
  const key = JSON.stringify([[...names.skip], [...names.names]]);
  if (key !== named) { // each answer keeps the name of its project, so all is read again
    for (const known of [messages, calls, files]) known.clear();
    named = key;
  }
  const found = [];
  await usage.walk(dir, found);
  // Sessions before their agents, which start out in the session's project.
  const session = (name) => (name.includes(`${path.sep}subagents${path.sep}`) ? `${name.split(`${path.sep}subagents${path.sep}`)[0]}.jsonl` : '');
  found.sort((a, b) => !!session(a) - !!session(b));
  const todo = [];
  for (const name of found) {
    try {
      const { size } = await fs.promises.stat(name);
      const file = files.get(name) || { pos: 0, project: 'Geral', muted: false };
      if (size < file.pos) file.pos = 0; // rewritten
      if (size > file.pos) todo.push({ name, file, size: size - file.pos });
    } catch {
      // gone, or unreadable right now
    }
  }
  const all = todo.reduce((sum, t) => sum + t.size, 0);
  let done = 0;
  for (const { name, file, size } of todo) {
    const main = !file.pos && files.get(session(name));
    if (main) file.project = main.project;
    try {
      file.pos = await usage.readLines(name, file.pos, (line) => take(line, file, names));
      files.set(name, file);
    } catch {
      // tried again on the next scan
    }
    done += size;
    onProgress(done / all);
  }
}

const top = (map) => {
  const sum = [...map.values()].reduce((a, b) => a + b, 0);
  return [...map].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, n]) => ({ name, share: sum ? (100 * n) / sum : 0 }));
};
const bump = (map, key, n) => map.set(key, (map.get(key) || 0) + n);

function summarize(days, now = Date.now()) {
  const today = midnight(now);
  const all = [...messages.values()].filter((m) => m.ts <= now);
  const first = all.reduce((min, m) => Math.min(min, m.ts), now);
  const from = days ? Math.max(midnight(daysBefore(today, days - 1)), midnight(first)) : midnight(first);
  const [projects, tools, slots, used] = [new Map(), new Map(), new Set(), new Set()];
  const hours = Array(24).fill(0);
  const week = Array(7).fill(0);
  for (const m of all) {
    if (m.ts < from) continue;
    const d = new Date(m.ts);
    bump(projects, m.project, m.tokens);
    slots.add(Math.floor(m.ts / SLOT_MS));
    used.add(midnight(m.ts));
    hours[d.getHours()] += 1;
    week[d.getDay()] += 1;
  }
  let [added, removed] = [0, 0];
  for (const c of calls.values()) {
    if (c.ts < from || c.ts > now) continue;
    bump(tools, c.tool, 1);
    added += c.added;
    removed += c.removed;
  }
  // A weekday that came more often than another is not a busier one.
  const times = Array(7).fill(0);
  for (let d = from; d <= today; d = midnight(daysBefore(d, -1))) times[new Date(d).getDay()] += 1;
  return { from, days: used.size, projects: top(projects), tools: top(tools), hours, week: week.map((n, i) => (times[i] ? n / times[i] : 0)), added, removed, ms: slots.size * SLOT_MS };
}

// What does not depend on the period: the last 7 days against the 7 before
// them, up to this time of the day in both, and the day with the most tokens.
function overall(now = Date.now()) {
  const today = midnight(now);
  const [start, before, until] = [midnight(daysBefore(today, 6)), midnight(daysBefore(today, 13)), daysBefore(now, 7)];
  const perDay = new Map();
  let [recent, previous, first] = [0, 0, Infinity];
  for (const m of messages.values()) {
    if (m.ts > now) continue;
    first = Math.min(first, m.ts);
    bump(perDay, midnight(m.ts), m.tokens);
    if (m.ts >= start) recent += m.tokens;
    else if (m.ts >= before && m.ts <= until) previous += m.tokens;
  }
  const [day, tokens] = [...perDay].reduce((a, b) => (b[1] > a[1] ? b : a), [0, 0]);
  return { change: previous && first < daysBefore(before, -1) ? (100 * (recent - previous)) / previous : null, record: day ? { day, tokens } : null };
}

const report = () => ({ periods: Object.fromEntries(PERIODS.map((d) => [d, summarize(d)])), ...overall() });

// ---- The side of the plugin ----

let worker = null;
let asking = null; // { onNews, onFault } of the question not answered yet

function answer(how, what) {
  const to = asking;
  asking = null;
  if (to) to[how](what);
}

// Asks for new numbers. onNews gets { progress } while it reads for the first
// time, then { report }; onFault what went wrong. One question at a time.
function ask(onNews, onFault) {
  if (asking) return;
  asking = { onNews, onFault };
  if (!worker) {
    let mine;
    try {
      mine = new Worker(__filename, { workerData: 'stats' });
    } catch (e) {
      return answer('onFault', `${e}`);
    }
    worker = mine;
    const end = (why) => {
      if (worker !== mine) return;
      worker = null;
      answer('onFault', why);
    };
    mine.on('message', (news) => {
      if (news.fault) answer('onFault', news.fault);
      else if (news.report) answer('onNews', news);
      else if (asking) asking.onNews(news);
    });
    mine.on('error', (e) => end(`${e}`));
    mine.on('exit', (code) => end(`thread ended: ${code}`));
    mine.unref();
  }
  worker.postMessage('read');
}

if (!isMainThread && workerData === 'stats') {
  let shown = -1;
  let ready = false;
  parentPort.on('message', async () => {
    try {
      await scan((part) => {
        const progress = Math.floor(part * 100);
        if (!ready && progress !== shown) parentPort.postMessage({ progress });
        shown = progress;
      });
      ready = true;
      parentPort.postMessage({ report: report() });
    } catch (e) {
      parentPort.postMessage({ fault: `${e && e.stack ? e.stack : e}` });
    }
  });
}

module.exports = { PERIODS, ask, scan, summarize, overall, readNames, projectOf, changed, toolName };
