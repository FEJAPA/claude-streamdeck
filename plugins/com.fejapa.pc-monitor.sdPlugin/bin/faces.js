'use strict';
const { C, svg, text, rect, fit } = require('./lib/draw');

// One PC reading. pct fills the key; hot is the pair of amber/red thresholds.
// history: draw the recent samples (0-100) instead of the fill.
function pcKey(label, big, foot, pct, hot, history) {
  const color = pct >= hot[1] ? C.red : pct >= hot[0] ? C.amber : C.green;
  const h = Math.round(1.44 * Math.max(0, Math.min(100, pct || 0)));
  let back = h ? rect(0, 144 - h, 144, h, color, 0.35) : '';
  if (history) {
    back = history.map((v, i) => {
      const bar = Math.max(1, Math.round(1.44 * Math.max(0, Math.min(100, v))));
      return rect((36 - history.length + i) * 4, 144 - bar, 3, bar, color, 0.5);
    }).join('');
  }
  return svg(back + text(30, 24, C.muted, label, 700) + text(90, fit(big, 50), C.fg, big, 700) + text(126, fit(foot, 22), C.muted, foot));
}

module.exports = { pcKey };
