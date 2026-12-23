'use strict';
const { C, svg, text, rect } = require('./lib/draw');

// Discord microphone ('mic') or sound ('som'). t runs 0 to 1 while the key
// changes to its new state: the slash is drawn or erased and a ring spreads.
function discordKey(kind, off, t = 1) {
  const p = off ? t : 1 - t; // how much of the slash is drawn
  const color = off ? C.red : C.green;
  const line = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const icon = kind === 'som'
    ? line('M40 72 V62 A32 32 0 0 1 104 62 V72', 8, C.fg) + `<rect x="33" y="62" width="18" height="30" rx="7" fill="${C.fg}"/><rect x="93" y="62" width="18" height="30" rx="7" fill="${C.fg}"/>`
    : `<rect x="58" y="18" width="28" height="46" rx="14" fill="${C.fg}"/>` + line('M46 50 A26 26 0 0 0 98 50', 7, C.fg) + line('M72 77 V92', 7, C.fg) + line('M56 94 H88', 7, C.fg);
  const end = (from) => (from + 72 * p).toFixed(1);
  const slash = p > 0.02 ? line(`M36 24 L${end(36)} ${end(24)}`, 18, C.bg) + line(`M36 24 L${end(36)} ${end(24)}`, 9, C.red) : '';
  const ring = t < 1 ? `<circle cx="72" cy="58" r="${(28 + 60 * t).toFixed(1)}" fill="none" stroke="${color}" stroke-width="6" stroke-opacity="${(1 - t).toFixed(2)}"/>` : '';
  const word = kind === 'som' ? (off ? 'SEM SOM' : 'SOM ON') : off ? 'MIC MUDO' : 'MIC ON';
  return svg(rect(0, 0, 144, 144, color, (0.15 + 0.2 * p).toFixed(2)) + ring + icon + slash + text(130, 22, C.fg, word, 700));
}

module.exports = { discordKey };
