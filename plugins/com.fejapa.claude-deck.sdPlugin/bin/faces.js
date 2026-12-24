'use strict';
// What the Claude keys look like.
const { C, FONT, esc, svg, text, rect, fit, snug } = require('./lib/draw');
const SPRITES = require('./sprites.json');

const STALE_MS = 100 * 60e3; // a snapshot older than this is drawn greyed out

// The keys of the Claude screen come in groups, told apart by a frame: plan
// limits, tokens and use over time, and what is going on now (which also has a
// tinted back).
const GROUPS = { limit5h: C.blue, limitweek: C.blue, limitmodel: C.blue, tokens: C.orange, stats: C.orange, clawd: C.purple, session: C.purple, crew: C.purple };
function framed(face, kind) {
  const color = GROUPS[kind];
  if (!color) return face;
  const from = face.indexOf('/>') + 2; // after the background
  const corner = (turn) => `<path d="M0 0H19V3A16 16 0 0 0 3 19H0Z" fill="${C.bg}" transform="rotate(${turn} 72 72)"/>`;
  return face.slice(0, from) + (color === C.purple ? rect(0, 0, 144, 144, color, 0.13) : '')
    + `<g transform="translate(7 7) scale(0.903)">${face.slice(from, -'</svg>'.length)}</g>` + [0, 90, 180, 270].map(corner).join('')
    + `<rect x="3" y="3" width="138" height="138" rx="16" fill="none" stroke="${color}" stroke-width="5"/></svg>`;
}

// Of the number as it is shown, without decimals.
const levelColor = (pct) => (Math.round(pct) >= 85 ? C.red : Math.round(pct) >= 60 ? C.amber : C.green);

function fmtTokens(n) {
  const units = [
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'k'],
  ];
  for (const [unit, suffix] of units) {
    if (n >= unit * 0.9995) {
      const v = n / unit;
      return (v >= 100 ? v.toFixed(0) : v.toFixed(1)).replace('.', ',') + suffix;
    }
  }
  return String(Math.round(n));
}

function fmtDuration(ms) {
  const min = Math.max(0, Math.floor(ms / 60e3));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m`;
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

// '03:50' today, 'qui 19:00' on another day.
function fmtClock(ts, now) {
  const d = new Date(ts);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date(now).toDateString() ? hm : `${WEEKDAYS[d.getDay()]} ${hm}`;
}

// w: { pct, resetsAt, ageMs } or null; ageMs: how long ago it was read.
// left: show what remains and the clock time of the reset instead.
function limitKey(label, w, now, left = false) {
  const head = text(30, snug(label, 24), C.muted, label, 700);
  if (!w) return svg(head + text(90, 52, C.muted, '--', 700) + text(126, 22, C.muted, 'sem dados'));
  if (w.resetsAt && w.resetsAt <= now) {
    // The window rolled over after the snapshot, so its value is unknown.
    return svg(head + text(90, 52, C.muted, '--', 700) + text(126, 22, C.muted, 'resetou'));
  }
  const color = levelColor(w.pct);
  const h = Math.round((144 * w.pct) / 100);
  const fill = h ? rect(0, 144 - h, 144, h, color, 0.35) : '';
  const shown = Math.round(left ? 100 - w.pct : w.pct);
  const big = text(90, 52, w.ageMs > STALE_MS ? C.muted : C.fg, `${shown}%`, 700);
  let foot = '';
  if (left) foot = text(126, 19, C.muted, w.resetsAt ? `livre ${fmtClock(w.resetsAt, now)}` : 'livre');
  else if (w.resetsAt) foot = text(126, 22, C.muted, fmtDuration(w.resetsAt - now));
  return svg(fill + head + big + foot);
}

const TOKEN_LABELS = { today: 'HOJE', window: 'JANELA 5H', week: '7 DIAS', models: 'MODELOS' };

// s: result of usage.summarize(), or null while the first scan runs.
// detail: break the period down (or, for models, show tokens instead of share).
function tokensKey(view, s, now, detail = false) {
  const head = rect(48, 40, 48, 3, C.orange) + text(30, 22, C.muted, TOKEN_LABELS[view] || TOKEN_LABELS.today, 700);
  if (!s) return svg(head + text(90, 46, C.muted, '...', 700));
  const rows = (lines) => lines.map((l, i) => text(70 + i * 28, snug(l, 23), i ? C.muted : C.fg, l, i ? 400 : 700)).join('');
  if (view === 'models') {
    if (!s.models.length) return svg(head + text(90, 24, C.muted, 'sem uso hoje'));
    const top = s.models.slice(0, 3);
    return svg(head + rows(top.map((m) => `${m.name} ${detail ? fmtTokens(m.total) : `${Math.round(m.share)}%`}`)));
  }
  const b = view === 'window' ? s.window : view === 'week' ? s.week : s.today;
  if (detail) return svg(head + rows([`saída ${fmtTokens(b.out)}`, `cache ${fmtTokens(b.cr + b.cw)}`, `${b.msgs} msgs`]));
  let foot = `saída ${fmtTokens(b.out)}`;
  if (view === 'window') foot = s.window.endsAt > now ? `resta ${fmtDuration(s.window.endsAt - now)}` : 'livre';
  return svg(head + text(94, 46, C.fg, fmtTokens(b.total), 700) + text(126, 22, C.muted, foot));
}

// mood: 'calm' | 'tense' | 'panic'. frame alternates while a session is active.
// jump: he hops with a heart for a moment after being pressed.
// pose: 'sleep' (eyes shut, zZ) or 'dizzy' (wobbles, after too many presses).
function clawdKey({ mood = 'calm', active = false, frame = 0, caption = '', jump = false, pose = '', back = '', asks = false } = {}) {
  const up = active && frame % 2 === 1;
  const top = jump ? (frame % 2 ? 20 : 12) : up ? 26 : 30;
  const dx = pose === 'dizzy' ? (frame % 2 ? 5 : -5) : 0;
  const p = [back, rect(32 + dx, top, 80, 48, C.orange), rect(24 + dx, top + 16, 8, 16, C.orange), rect(112 + dx, top + 16, 8, 16, C.orange)];
  // Feet stay on the ground at y=94; on the "up" frame two legs lift.
  [40, 56, 80, 96].forEach((x, i) => {
    const h = jump ? 12 : up ? (i % 2 ? 20 : 12) : 16;
    p.push(rect(x + dx, top + 48, 8, h, C.orange));
  });
  if (asks) p.push(text(top + 22, 40, C.fg, '?', 700, 14));
  else if (jump) p.push(rect(4, top, 6, 6, C.red), rect(14, top, 6, 6, C.red), rect(4, top + 6, 16, 6, C.red), rect(8, top + 12, 8, 6, C.red));
  if (pose === 'sleep') {
    p.push(rect(46, top + 18, 12, 4, C.bg), rect(86, top + 18, 12, 4, C.bg));
    p.push(text(top + 2, 20, C.muted, 'z', 700, 124), text(top - 8, 26, C.muted, 'Z', 700, 134));
  } else if (pose === 'dizzy') {
    // One eye wide, one narrow, swapping every frame.
    const a = frame % 2;
    p.push(rect(46 + dx, top + (a ? 6 : 12), 12, a ? 20 : 8, C.bg), rect(86 + dx, top + (a ? 12 : 6), 12, a ? 8 : 20, C.bg));
  } else if (mood === 'panic') p.push(rect(46, top + 14, 12, 5, C.bg), rect(86, top + 14, 12, 5, C.bg));
  else p.push(rect(48, top + 8, 8, 16, C.bg), rect(88, top + 8, 8, 16, C.bg));
  if (mood !== 'calm' && !pose) p.push(rect(122, top - 6 + (frame % 2) * 6, 6, 10, C.blue));
  if (caption) p.push(text(126, 22, back ? C.fg : C.muted, caption, back ? 700 : 400));
  return svg(p.join(''));
}

// What the Claude sessions are doing, together. state: 'waiting' (one needs an
// answer: caption says which kind, on a flashing amber key), 'done' (a reply is
// ready: Clawd hops on green), 'busy' (Clawd with a filling thought bubble,
// count sessions) or 'idle' (asleep).
function alertKey(state, frame, { caption = '', count = 1 } = {}) {
  if (state === 'waiting') return clawdKey({ jump: true, asks: true, frame, caption, back: rect(0, 0, 144, 144, C.amber, frame % 2 ? 0.25 : 0.6) });
  if (state === 'done') return clawdKey({ jump: true, frame, caption: 'pronto!', back: rect(0, 0, 144, 144, C.green, frame % 2 ? 0.25 : 0.6) });
  if (state === 'idle') return clawdKey({ pose: 'sleep', caption: 'livre' });
  const step = frame % 4;
  const y = 58 + (step % 2) * 2;
  const clawd = rect(16, y, 60, 36, C.orange) + rect(10, y + 12, 6, 12, C.orange) + rect(76, y + 12, 6, 12, C.orange)
    + [22, 34, 52, 64].map((x) => rect(x, y + 36, 6, 102 - y - 36, C.orange)).join('')
    + rect(32, y + 4, 6, 11, C.bg) + rect(60, y + 4, 6, 11, C.bg); // eyes turned up to the bubble
  const bubble = `<rect x="58" y="8" width="78" height="34" rx="17" fill="${C.fg}"/><circle cx="82" cy="49" r="5" fill="${C.fg}"/>`
    + [77, 97, 117].map((x, i) => `<circle cx="${x}" cy="25" r="6" fill="${i < step ? C.orange : '#D9D4C7'}"/>`).join('');
  return svg(clawd + bubble + text(128, 21, C.fg, count > 1 ? `${count} pensando` : 'pensando', 700));
}

// ---- Sessions and agents, with the Clawd Plus characters ----

const FAMILY = { haiku: '#2FBF71', sonnet: '#F5C518', opus: '#FF8A1F', fable: '#FF1F44' };
const ROLES = [
  [/front|design|artist|\bui\b|\bux\b/i, 'artist'],
  [/back|data|devops|exec|program|develop|coder|general|engineer/i, 'programmer'],
  [/plan|estrateg|architect|manager|lead|document/i, 'manager'],
];
const familyOf = (model) => (/(haiku|sonnet|opus|fable)/i.exec(model || '') || ['', 'other'])[1].toLowerCase();
const roleOf = (type) => (ROLES.find(([re]) => re.test(type)) || [0, 'researcher'])[1];

// A character drawn from its 26x20 grid, cell px wide each.
function sprite(name, frame, x, y, cell, opacity = 1) {
  const frames = SPRITES[name] || SPRITES.other;
  const paths = frames[frame % frames.length].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('');
  return `<g transform="translate(${x} ${y}) scale(${cell})" opacity="${opacity}">${paths}</g>`;
}

// Breaks str into at most lines rows of about max characters.
const size = (str) => Array.from(str).length; // an emoji counts as one
const chunks = (str, max) => Array.from({ length: Math.ceil(size(str) / max) }, (_, i) => Array.from(str).slice(i * max, (i + 1) * max).join(''));
const cutTo = (str, max) => (size(str) > max ? `${Array.from(str).slice(0, max - 1).join('')}…` : str);

// split: a word longer than a row goes on in the next one, as paths do.
function wrap(str, max, lines = 2, split = false) {
  const rows = [];
  let row = '';
  const words = String(str).split(/\s+/).filter(Boolean);
  for (const word of split ? words.flatMap((w) => chunks(w, max)) : words) {
    if (row && size(`${row} ${word}`) > max) {
      rows.push(row);
      row = word;
    } else row = row ? `${row} ${word}` : word;
  }
  if (row) rows.push(row);
  const cut = rows.slice(0, lines).map((l) => cutTo(l, max));
  if (rows.length > lines && !cut[lines - 1].endsWith('…')) cut[lines - 1] = `${Array.from(cut[lines - 1]).slice(0, max - 1).join('')}…`;
  return cut;
}

const title = (str, y) => wrap(str, 13).map((l, i) => text(y + i * 21, snug(l, 20), C.fg, l, 700)).join('');

// One session: its model's Clawd working, asking (amber) or resting.
function sessionKey(s, frame) {
  const live = s.agents.filter((a) => a.running).length;
  let back = '';
  let foot = text(136, 19, C.muted, 'livre');
  let clawd = sprite('walk', 0, 33, -6, 3, 0.55);
  if (s.state === 'waiting') {
    back = rect(0, 0, 144, 144, C.amber, frame % 2 ? 0.2 : 0.55);
    // What it asks for takes the place of the character; the app has it in full.
    if (s.ask) {
      const name = cutTo(s.name, 16);
      return svg(back + text(24, 22, C.fg, s.reason, 700) + wrap(s.ask, 14, 4, true).map((l, i) => text(52 + i * 21, snug(l, 18), C.fg, l, 700)).join('') + text(137, snug(name, 15), C.fg, name));
    }
    foot = text(136, 21, C.fg, s.reason, 700);
    clawd = sprite('dance', frame, 33, -6, 3);
  } else if (s.state === 'busy') {
    back = rect(0, 0, 144, 5, FAMILY[familyOf(s.model)] || C.orange);
    foot = text(136, 19, C.orange, `pensando${'.'.repeat(frame % 4)}`, 700);
    clawd = sprite(familyOf(s.model), frame, 33, -2, 3);
  }
  const badge = live ? `<circle cx="126" cy="22" r="15" fill="${C.purple}"/>` + text(29, 20, '#1F1E1D', live, 700, 126) : '';
  return svg(back + clawd + badge + title(s.name, 82) + foot);
}

// How full the session's context is and whether it was compacted.
function contextKey(s, now) {
  const n = s.compacts;
  const when = n && s.compactedAt ? `há ${fmtDuration(now - s.compactedAt)}` : '';
  return svg(text(26, 20, C.muted, 'CONTEXTO', 700) + text(72, 40, C.fg, s.ctx ? fmtTokens(s.ctx) : '--', 700)
    + (n ? text(104, fit(`compactada ${n}x`, 20) + 3, C.amber, `compactada ${n}x`, 700) + text(130, 20, C.muted, when) : text(104, 20, C.green, 'não', 700) + text(128, 20, C.green, 'compactada', 700)));
}

// One subagent. detail: numbers instead of the character.
function agentKey(a, frame, now, detail) {
  const family = familyOf(a.model);
  const color = FAMILY[family] || C.muted;
  const time = fmtElapsed((a.running ? now : a.endedAt) - a.startedAt);
  const bar = rect(0, 0, 144, 5, color, a.running ? 1 : 0.4);
  if (detail) {
    const lines = [family === 'other' ? 'modelo ?' : family[0].toUpperCase() + family.slice(1), a.running ? cutTo(a.tool.split('__').pop(), 14) || 'pensando' : 'terminou', `${fmtTokens(a.ctx)} ctx`, time];
    return svg(bar + lines.map((l, i) => text(36 + i * 31, fit(l, 23), i ? C.fg : color, l, 700)).join(''));
  }
  const name = family === 'other' ? 'other' : `${roleOf(a.type)}-${family}`;
  return svg(bar + sprite(name, a.running ? frame : 0, 33, 4, 3, a.running ? 1 : 0.55) + title(a.name, 88) + text(136, 19, a.running ? C.orange : C.green, a.running ? time : 'pronto', 700));
}

// 42s, 3m 05s, 1h 02m
function fmtElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  return fmtDuration(ms);
}

// All agents running now, over every session.
function crewKey(n, frame, open) {
  const names = ['programmer-opus', 'researcher-sonnet', 'artist-fable'];
  const crew = n ? names.slice(0, Math.min(3, n)).map((s, i, l) => sprite(s, frame + i, 72 - 26 - (l.length - 1) * 17 + i * 34, 26, 2)).join('') : sprite('walk', 0, 33, 4, 3, 0.55);
  return svg((open ? rect(0, 0, 144, 144, C.purple, 0.3) : '') + text(24, 20, C.muted, 'AGENTES', 700) + crew + (n ? text(110, 40, C.fg, n, 700) + text(134, 19, C.muted, 'rodando') : text(116, 22, C.muted, 'nenhum') + text(138, 18, C.muted, 'rodando')));
}

// kind: 'back' or 'more'; label under the arrow.
function navKey(kind, label) {
  const arrow = kind === 'back' ? 'M88 26 L50 60 L88 94' : 'M56 26 L94 60 L56 94';
  return svg(`<path d="${arrow}" fill="none" stroke="${C.purple}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>` + text(130, 22, C.fg, label, 700));
}

const emptyKey = (str = '') => svg(wrap(str, 11).map((l, i) => text(70 + i * 24, 20, C.muted, l)).join(''));

// ---- How Claude was used ----

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const STATS = {
  projects: (p, r, page) => listFace('PROJETOS', p.projects, page),
  tools: (p, r, page) => listFace('FERRAMENTAS', p.tools, page),
  lines: (p) => text(30, 20, C.muted, 'LINHAS', 700) + text(80, snug(`+${fmtTokens(p.added)}`, 38), C.green, `+${fmtTokens(p.added)}`, 700) + text(120, snug(`−${fmtTokens(p.removed)}`, 30), C.red, `−${fmtTokens(p.removed)}`, 700),
  time: (p) => numberFace('COM O CLAUDE', p.ms < 10 * 3600e3 ? fmtDuration(p.ms) : `${Math.round(p.ms / 3600e3)}h`, p.days ? `${fmtDuration(p.ms / p.days)} por dia` : ''),
  hours: (p) => barsFace(p.hours, 'PICO', (i) => `${i}h`, [[0, '0h'], [6, '6h'], [12, '12h'], [18, '18h']]),
  week: (p) => barsFace([1, 2, 3, 4, 5, 6, 0].map((d) => p.week[d]), 'MAIS USO', (i) => WEEKDAYS[(i + 1) % 7], [...'STQQSSD'].map((l, i) => [i, l])),
  change: (p, r) => (r.change === null ? numberFace('SEMANA', '--', 'sem a anterior') : numberFace('SEMANA', `${['−', '', '+'][Math.sign(Math.round(r.change)) + 1]}${fmtTokens(Math.abs(Math.round(r.change)))}%`, 'contra a anterior')),
  record: (p, r) => (r.record ? numberFace('RECORDE', fmtTokens(r.record.tokens), `${WEEKDAYS[new Date(r.record.day).getDay()]} ${dayMonth(r.record.day)}`) : numberFace('RECORDE', '--', '')),
};
const STATS_VIEWS = ['period', ...Object.keys(STATS)];
const dayMonth = (t) => `${new Date(t).getDate()} ${MONTHS[new Date(t).getMonth()]}`;
const numberFace = (name, big, foot) => text(30, snug(name, 20), C.muted, name, 700) + text(88, snug(big, 46), C.fg, big, 700) + text(126, snug(foot, 18), C.muted, foot);

// Three to a page, each with its share as a bar.
function listFace(name, list, page) {
  const pages = Math.max(1, Math.ceil(list.length / 3));
  const at = page % pages;
  const head = `${name}${pages > 1 ? ` ${at + 1}/${pages}` : ''}`;
  const rows = list.slice(at * 3, at * 3 + 3).map((it, i) => {
    const value = `${it.share < 1 ? '<1' : Math.round(it.share)}%`;
    const y = 54 + i * 36;
    const room = 124 - 10.5 * value.length; // beside the number
    const sizeOf = (str) => Math.min(17, Math.floor((snug(str, 99) * room) / 136));
    let letters = 12;
    while (letters > 4 && sizeOf(cutTo(it.name, letters)) < 11) letters -= 1; // a short name reads better than a tiny one
    const label = cutTo(it.name, letters);
    const fits = sizeOf(label);
    return `<text x="8" y="${y}" ${FONT} font-size="${fits}" font-weight="700" fill="${C.fg}">${esc(label)}</text><text x="136" y="${y}" text-anchor="end" ${FONT} font-size="17" font-weight="700" fill="${C.orange}">${esc(value)}</text>`
      + rect(8, y + 7, 128, 6, C.fg, 0.12) + rect(8, y + 7, Math.max(2, Math.round(1.28 * it.share)), 6, C.orange);
  }).join('');
  return text(27, snug(head, 17), C.muted, head, 700) + (rows || text(90, 20, C.muted, 'sem uso'));
}

// Columns, the tallest one lit and named on top. marks: [column, label] below.
function barsFace(list, name, labelOf, marks) {
  const max = Math.max(...list);
  if (!max) return numberFace(name, '--', 'sem uso');
  const peak = list.indexOf(max);
  const step = 132 / list.length;
  const bars = list.map((n, i) => {
    const h = Math.max(2, Math.round((66 * n) / max));
    return rect((6 + i * step).toFixed(1), 116 - h, (step - (list.length > 12 ? 1.2 : 4)).toFixed(1), h, i === peak ? C.orange : C.muted, i === peak ? 1 : 0.6);
  }).join('');
  const head = `${name} ${labelOf(peak).toUpperCase()}`;
  return text(32, snug(head, 22), C.fg, head, 700) + bars + marks.map(([i, l]) => text(135, 14, C.muted, l, 700, (6 + (i + 0.5) * step).toFixed(1))).join('');
}

// r: the report of stats.js, or null while it reads for the first time.
// period: 7, 30 or 0 (everything); page: which of a list's pages; stale: no new
// reading for a while, drawn faded.
function statsKey(view, r, period, { page = 0, progress = 0, failed = false, stale = false } = {}) {
  const body = view === 'period' ? rect(0, 0, 144, 144, C.orange, 0.15) + numberFace('PERÍODO', period ? `${period} dias` : 'tudo', stale ? 'parou de ler' : r ? `desde ${dayMonth(r.periods[period].from)}` : '')
    : r ? STATS[view](r.periods[period], r, page)
      : text(68, 24, C.muted, failed ? 'não deu' : 'lendo', 700) + text(104, failed ? 20 : 32, C.fg, failed ? 'para ler' : `${progress}%`, 700);
  return svg(stale ? `<g opacity="0.5">${body}</g>` : body);
}

module.exports = { STATS_VIEWS, statsKey, framed, limitKey, tokensKey, clawdKey, alertKey, wrap, sessionKey, contextKey, agentKey, crewKey, navKey, emptyKey, fmtTokens, fmtDuration, STALE_MS };
