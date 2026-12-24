'use strict';
const { C, FONT, esc, svg, text, rect, fit } = require('./lib/draw');

const clamp = (pct) => Math.max(0, Math.min(100, pct || 0));
// Of the number as it is shown, without decimals.
const tone = ({ pct, hot, level = pct }) => (Math.round(level) >= hot[1] ? C.red : Math.round(level) >= hot[0] ? C.amber : C.green);

// One PC reading, r: { label, big, foot, pct, hot, level }. pct fills the key;
// hot is the pair of amber/red thresholds for level, which is pct if left out.
// history: draw the recent samples (0-100) instead of the fill.
function pcKey(r, history) {
  const { label, big, foot } = r;
  const color = tone(r);
  const h = Math.round(1.44 * clamp(r.pct));
  let back = h ? rect(0, 144 - h, 144, h, color, 0.35) : '';
  if (history) {
    back = history.map((v, i) => {
      const bar = Math.max(1, Math.round(1.44 * clamp(v)));
      return rect((36 - history.length + i) * 4, 144 - bar, 3, bar, color, 0.5);
    }).join('');
  }
  return svg(back + text(30, 24, C.muted, label, 700) + text(90, fit(big, 50), C.fg, big, 700) + text(126, fit(foot, 22), C.muted, foot));
}

// Several readings on one key, a row each, with a bar or, where r.history is
// given, its graph.
function pcAllKey(list) {
  return svg(list.map((r, i) => {
    const y = 34 + i * 45;
    const color = tone(r);
    const back = r.history ? r.history.map((v, x) => {
      const bar = Math.max(1, Math.round(0.4 * clamp(v)));
      return rect((36 - r.history.length + x) * 4, y + 9 - bar, 3, bar, color, 0.5);
    }).join('') : rect(10, y + 8, 124, 6, C.fg, 0.12) + rect(10, y + 8, Math.round(1.24 * clamp(r.pct)), 6, color);
    return back + `<text x="10" y="${y}" ${FONT} font-size="22" font-weight="700" fill="${r.history ? C.fg : color}">${esc(r.label)}</text><text x="134" y="${y}" text-anchor="end" ${FONT} font-size="27" font-weight="700" fill="${C.fg}">${esc(r.big)}</text>`;
  }).join(''));
}

module.exports = { pcKey, pcAllKey };
