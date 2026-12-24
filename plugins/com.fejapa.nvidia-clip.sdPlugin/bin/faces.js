'use strict';
const { C, svg, text, rect, snug, cutTo } = require('./lib/draw');

const stroke = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

// Saves the last minutes of the game, or turns the replay on and off ('toggle',
// 'note'). state: '' | 'busy' | 'ok' | 'fail' | 'lost' | 'nowhere' | 'none' | 'unsure' | 'toggle' | 'note'.
function clipKey(state, foot, frame = 0) {
  const color = { ok: C.green, fail: C.red, lost: C.red, nowhere: C.red, none: C.red, unsure: C.amber, note: C.amber }[state] || C.purple;
  const a = state === 'busy' || state === 'toggle' ? (frame * 24) % 360 : 0;
  const icon = state === 'ok' ? stroke('M46 60 L66 80 L100 42', 13, C.green)
    : `<g transform="rotate(${-a} 72 58)">${stroke('M43 40 A34 34 0 1 1 38 62', 8, color)}<path d="M30 28 L52 30 L38 50 Z" fill="${color}"/></g><path d="M64 44 L88 58 L64 72 Z" fill="${C.fg}"/>`;
  const under = cutTo(foot, 21);
  const word = { busy: 'SALVANDO', ok: 'SALVO', fail: 'SEM ATALHO', lost: 'SEM RESPOSTA', nowhere: 'SEM PASTA', none: 'SEM NVIDIA', unsure: 'NÃO CONFIRMEI', toggle: 'REPLAY', note: 'REPLAY' }[state] || 'CLIPE';
  return svg(rect(0, 0, 144, 144, color, ['ok', 'fail', 'lost', 'nowhere', 'none'].includes(state) ? 0.3 : 0.15) + icon + text(116, snug(word, 22), C.fg, word, 700) + text(136, snug(under, 16), C.muted, under));
}

module.exports = { clipKey };
