'use strict';
const { C, svg, text, rect, fit } = require('./lib/draw');

const poly = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`;
const CARDS = [
  rect(36, 44, 72, 42, C.orange) + rect(50, 52, 8, 14, C.bg) + rect(86, 52, 8, 14, C.bg) + [42, 58, 78, 94].map((x) => rect(x, 86, 8, 14, C.orange)).join(''),
  poly('72,110 30,68 30,50 44,38 58,38 72,52 86,38 100,38 114,50 114,68', C.red),
  poly('72,28 84,58 116,60 91,80 100,112 72,94 44,112 53,80 28,60 60,58', C.amber),
  `<circle cx="72" cy="72" r="38" fill="${C.blue}"/>`,
  poly('72,32 114,108 30,108', C.green),
  poly('72,28 108,72 72,116 36,72', '#B58CE0'),
];

// card: index into CARDS; state: 'hidden' | 'open' | 'matched'; note: end-of-game text.
function memoryKey(card, state, note = '') {
  if (note) return svg(rect(0, 0, 144, 144, C.green, 0.25) + text(66, 30, C.fg, 'BOA!', 700) + text(104, fit(note, 22), C.muted, note));
  if (state === 'hidden') return svg(rect(12, 12, 120, 120, C.pink, 0.25) + text(92, 56, C.pink, '?', 700));
  return svg((state === 'matched' ? rect(0, 0, 144, 144, C.green, 0.25) : '') + CARDS[card]);
}

module.exports = { CARDS, memoryKey };
