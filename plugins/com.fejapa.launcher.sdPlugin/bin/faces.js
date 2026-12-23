'use strict';
const { C, svg, text, rect, fit } = require('./lib/draw');

// changes: null when not a git repository.
function projectKey(name, changes) {
  const words = name.split(' ');
  const cut = Math.ceil(words.length / 2);
  const lines = words.length > 1 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [name];
  const y = lines.length > 1 ? [56, 86] : [72];
  const body = lines.map((l, i) => text(y[i], fit(l, 27), C.fg, l, 700)).join('');
  let foot = text(126, 20, C.muted, 'abrir');
  if (changes === 0) foot = text(126, 20, C.green, 'em dia');
  else if (changes > 0) foot = text(126, 20, C.amber, `${changes} mud.`);
  return svg(rect(0, 0, 144, 10, C.purple) + body + foot);
}

function launchKey(big, label, color) {
  return svg(rect(0, 0, 144, 100, color || C.orange, 0.9) + text(68, fit(big, 48), '#FFFFFF', big, 700) + text(128, fit(label, 21), C.fg, label));
}

function gameModeKey(on) {
  return svg((on ? rect(0, 0, 144, 144, C.green, 0.35) : '') + text(34, 19, C.muted, 'MODO JOGO', 700) + text(92, 50, on ? C.green : C.muted, on ? 'ON' : 'OFF', 700));
}

module.exports = { projectKey, launchKey, gameModeKey };
