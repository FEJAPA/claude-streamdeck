'use strict';
const { C, svg, text, rect } = require('./lib/draw');

const FAN = { silent: ['SILENC.', 1], standard: ['PADRÃO', 2], turbo: ['TURBO', 3], full: ['MÁXIMO', 4] };

// state: '' | 'on' | 'busy' | 'fail'.
function fanKey(mode, state) {
  const [label, level] = FAN[mode] || FAN.standard;
  const color = state === 'on' ? C.green : C.blue;
  const bars = [0, 1, 2, 3].map((i) => rect(28 + i * 24, 84 - i * 12, 16, 14 + i * 12, color, i < level ? 1 : 0.2)).join('');
  const foot = { on: 'ativo', busy: 'trocando', fail: 'falhou' }[state] || '';
  return svg((state === 'on' ? rect(0, 0, 144, 144, C.green, 0.25) : '') + text(32, 24, C.fg, label, 700) + bars + text(126, 20, state === 'fail' ? C.red : C.muted, foot));
}

module.exports = { fanKey };
