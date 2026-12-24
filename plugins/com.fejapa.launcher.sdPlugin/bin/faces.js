'use strict';
const { C, svg, text, rect, fit, snug } = require('./lib/draw');

// g: { changes, unpushed }, or null when not a git repository; unpushed is null
// when there is nowhere to push to; or { failed }, when git did not answer; or
// { missing }, when there is no such folder.
function projectKey(name, g) {
  const words = name.split(' ');
  const cut = Math.ceil(words.length / 2);
  const lines = words.length > 1 ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [name];
  const notes = g && !g.missing ? [g.changes && [C.amber, `${g.changes} sem commit`], g.unpushed ? [C.blue, `${g.unpushed} sem push`] : g.changes && g.unpushed === null && [C.muted, 'sem remoto']].filter(Boolean) : [];
  const y = (lines.length > 1 ? [56, 86] : [72]).map((at) => at - (notes.length > 1 ? 14 : 0));
  const body = lines.map((l, i) => text(y[i], fit(l, 27), C.fg, l, 700)).join('');
  const fine = !!g && !g.failed && !g.missing && g.unpushed !== null;
  let foot = text(126, 20, fine ? C.green : C.muted, fine ? 'em dia' : !g ? 'abrir' : g.missing ? 'sem pasta' : g.failed ? 'git não leu' : 'sem remoto');
  if (notes.length) foot = notes.map(([color, str], i) => text((notes.length > 1 ? 108 : 126) + i * 24, snug(str, 19), color, str, 700)).join('');
  return svg(rect(0, 0, 144, 10, C.purple) + body + foot);
}

function launchKey(big, label, color) {
  return svg(rect(0, 0, 144, 100, color || C.orange, 0.9) + text(68, fit(big, 48), '#FFFFFF', big, 700) + text(128, fit(label, 21), C.fg, label));
}

function gameModeKey(on) {
  return svg((on ? rect(0, 0, 144, 144, C.green, 0.35) : '') + text(34, 19, C.muted, 'MODO JOGO', 700) + text(92, 50, on ? C.green : C.muted, on ? 'ON' : 'OFF', 700));
}

module.exports = { projectKey, launchKey, gameModeKey };
