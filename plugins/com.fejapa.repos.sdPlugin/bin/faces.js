'use strict';
const { C, svg, text, rect, snug, cutTo } = require('./lib/draw');

const HUB = {
  github: { name: 'GITHUB', cli: 'gh', unit: 'PR', color: C.muted, heat: ['#2D2C2A', '#1F5A33', '#2C8A48', '#3FBF63', '#7BEA95'] },
  gitlab: { name: 'GITLAB', cli: 'glab', unit: 'MR', color: '#FC6D26', heat: ['#2D2C2A', '#6B2F14', '#B04A17', '#FC6D26', '#FFB37A'] },
};
const FAULT = { missing: (cli) => ['instale', `o ${cli}`], login: (cli) => ['faça login', `no ${cli}`], host: () => ['servidor', 'inválido'] };

// kind: 'github' or 'gitlab'; g: result of its read(), null before the first one,
// or { fault }, which says why there are no numbers.
// fault: it could not be read for a while. The squares are the last weeks of activity.
function hubKey(kind, g, frame = 0, fault = false) {
  const { name, cli, unit, color: own, heat: shades } = HUB[kind];
  const head = text(23, 20, own, name, 700);
  if (g && g.fault) return svg(head + FAULT[g.fault](cli).map((line, i) => text(74 + i * 32, snug(line, 26), C.amber, line, 700)).join(''));
  if (!g) return svg(head + text(80, 46, C.muted, fault ? '--' : '...', 700) + (fault ? text(116, 19, C.muted, 'sem resposta') : ''));
  const weeks = (g.weeks || []).slice(-16); // none before they are read
  const top = Math.max(1, ...weeks.flat());
  const heat = weeks.map((w, x) => w.map((n, y) => rect(8 + x * 8, 92 + y * 7, 7, 6, shades[Math.ceil(4 * Math.sqrt(n / top))])).join('')).join('');
  // What there is to say takes turns; a failure and a conflict stay.
  const notes = [];
  if (g.state === 'run') notes.push([C.amber, `testando${'.'.repeat(Math.floor(frame / 2) % 4)}`]);
  if (g.review) notes.push([C.purple, `${g.review} p/ revisar`]);
  if (g.comments) notes.push([C.amber, `${g.comments} comentário${g.comments === 1 ? '' : 's'}`]);
  if (g.approved) notes.push([C.green, `aprovado: ${g.approved}/${g.open}`]);
  if (g.state === 'ok') notes.push([C.green, 'testes ok']);
  else if (g.state === 'part') notes.push([C.green, `testes ok: ${g.passed}/${g.open}`]);
  let back = '';
  let [color, foot] = notes.length ? notes[Math.floor(frame / 20) % notes.length] : [C.muted, g.open ? 'sem testes' : 'tudo em dia'];
  if (fault) [color, foot] = [C.muted, 'sem resposta'];
  else if (g.state === 'fail' || g.state === 'conflict') [color, back, foot] = [C.fg, rect(0, 0, 144, 144, C.red, frame % 6 < 3 ? 0.45 : 0.2), `${g.state === 'fail' ? 'falhou' : 'conflito'} ${g.what}`];
  if ([...foot].length > 17) foot = foot.replace(/^(\S+) .* ([!#]\d+)$/, '$1 $2'); // a long name leaves, the number stays
  foot = cutTo(foot, 17);
  const count = `${g.open} ${unit}${g.open === 1 ? '' : 's'}`;
  return svg(back + head + text(59, snug(count, 36), fault ? C.muted : C.fg, count, 700) + text(83, snug(foot, 18), color, foot, 700) + heat);
}

module.exports = { hubKey };
