'use strict';
const { C, svg, text, rect, snug, cutTo } = require('./lib/draw');

const stroke = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ICONS = {
  speaker: (c) => `<path d="M34 46 H50 L70 28 V92 L50 74 H34 Z" fill="${c}"/>` + stroke('M84 46 A20 20 0 0 1 84 74', 7, c) + stroke('M96 34 A36 36 0 0 1 96 86', 7, c),
  headphones: (c) => stroke('M36 70 V62 A36 36 0 0 1 108 62 V70', 8, c) + `<rect x="28" y="62" width="20" height="32" rx="8" fill="${c}"/><rect x="96" y="62" width="20" height="32" rx="8" fill="${c}"/>`,
};
const LINE = 15; // letters

// What a name suggests; "microfone" and "microphone" are no headphones.
const iconFor = (name) => (/head-?(phone|set|fone)|\bfones?\b|earphone|buds|airpods/i.test(name) ? 'headphones' : 'speaker');

// A name in two lines, by its words.
function twoLines(str) {
  const words = str.split(' ');
  let first = words.shift();
  while (words.length && `${first} ${words[0]}`.length <= LINE) first += ` ${words.shift()}`;
  return [first, words.join(' ')].filter(Boolean).map((l) => cutTo(l, LINE));
}

// The output in use. foot: what a press would do; state: '' | 'busy' | 'fail'.
function outputKey(icon, label, foot, state = '') {
  const color = { busy: C.muted, fail: C.red }[state] || C.blue;
  const drawing = ICONS[icon](state === 'busy' ? C.muted : C.fg);
  const under = cutTo(foot, 20);
  const lines = snug(label, 22) >= 17 ? [label] : twoLines(label);
  const name = lines.length === 1 ? drawing + text(118, snug(lines[0], 22), C.fg, lines[0], 700)
    : `<g transform="translate(22 -6) scale(0.7)">${drawing}</g>` + lines.map((l, i) => text(87 + i * 23, snug(l, 20), C.fg, l, 700)).join('');
  return svg(rect(0, 0, 144, 144, color, 0.2) + name + text(137, snug(under, 16), state === 'fail' ? C.red : C.muted, under));
}

module.exports = { outputKey, iconFor };
