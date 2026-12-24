'use strict';
const { C, FONT, esc, svg, text, rect, snug, cutTo } = require('./lib/draw');

const numberFace = (name, big, foot) => text(30, snug(name, 20), C.muted, name, 700) + text(88, snug(big, 46), C.fg, big, 700) + text(126, snug(foot, 18), C.muted, foot);

// Up to three rows: { name, value, share }, share being the bar, 0 to 100.
function rowsFace(head, list, empty) {
  const rows = list.map((it, i) => {
    const y = 54 + i * 36;
    const room = 124 - 10.5 * it.value.length; // beside the number
    const sizeOf = (str) => Math.min(17, Math.floor((snug(str, 99) * room) / 136));
    let letters = 12;
    while (letters > 4 && sizeOf(cutTo(it.name, letters)) < 11) letters -= 1; // a short name reads better than a tiny one
    const label = cutTo(it.name, letters);
    const fits = sizeOf(label);
    return `<text x="8" y="${y}" ${FONT} font-size="${fits}" font-weight="700" fill="${C.fg}">${esc(label)}</text><text x="136" y="${y}" text-anchor="end" ${FONT} font-size="17" font-weight="700" fill="${C.blue}">${esc(it.value)}</text>`
      + rect(8, y + 7, 128, 6, C.fg, 0.12) + rect(8, y + 7, Math.max(2, Math.round(1.28 * it.share)), 6, C.blue);
  }).join('');
  return text(27, snug(head, 17), C.muted, head, 700) + (rows || text(90, 20, C.muted, empty));
}

const BLUE = '#66C0F4';
const FAULT = { key: ['falta a', 'chave', 'toque aqui'], refused: ['chave', 'recusada', 'toque aqui'], account: ['Steam', 'sem conta'] };
const fmtHours = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)}h`);
const PAGES = 3; // of the hours
const OLD_MS = { friends: 10 * 60e3, hours: 25 * 60e3 }; // unread for this long, the numbers are too old

// view: 'friends' or 'hours'; s: result of steam.read(), null before the first
// one; page: of the hours, turned by a press.
function steamKey(view, s, { page = 0, frame = 0, now = Date.now() } = {}) {
  const face = (body, on = false) => svg((on ? rect(0, 0, 144, 144, BLUE, 0.18) : '') + rect(0, 0, 144, 5, BLUE) + body);
  const say = (a, b, color = C.fg, foot = '') => face(text(30, 20, C.muted, 'STEAM', 700) + text(78, snug(a, 26), color, a, 700) + text(108, snug(b, 26), color, b, 700) + text(134, 17, C.muted, foot));
  if (!s) return say('...', '', C.muted);
  if (s.fault) {
    const [a, b, foot] = FAULT[s.fault];
    return say(a, b, C.amber, foot);
  }
  const { at: readAt, data, failed } = s[view];
  if (!readAt) return say('sem', 'resposta', C.muted);
  const old = now - readAt > OLD_MS[view];
  if (old && !failed) return say('...', '', C.muted); // read before the key was hidden
  const stale = old;
  if (view === 'hours') {
    if (!data) return say('jogos', 'privados', C.muted);
    const at = page % PAGES;
    if (at) {
      const best = at === 1 ? data.bestRecent : data.bestTotal;
      return face(rowsFace(stale ? 'SEM RESPOSTA' : at === 1 ? '2 SEMANAS' : 'DESDE SEMPRE', best.map((g) => ({ name: g.name, value: fmtHours(g.minutes).replace(' min', 'm'), share: (100 * g.minutes) / best[0].minutes })), 'nada jogado'));
    }
    return face(numberFace('2 SEMANAS', fmtHours(data.recent), stale ? 'sem resposta' : `${fmtHours(data.total)} no total`));
  }
  if (!data) return say('amigos', 'privados', C.muted);
  const n = data.length;
  const playing = data.filter((f) => f.game).length;
  if (!n) return face(text(30, 20, C.muted, 'AMIGOS', 700) + text(88, 46, C.muted, '0', 700) + text(126, 18, C.muted, stale ? 'sem resposta' : 'online'));
  // One friend at a time under the count: the name and what is being played.
  const f = data[Math.floor(frame / 15) % n];
  const foot = stale ? 'sem resposta' : cutTo(f.game || 'online', 18);
  const head = playing ? `${playing} jogando` : 'AMIGOS';
  return face(text(28, snug(head, 20), playing ? C.green : C.muted, head, 700) + text(72, snug(`${n} on`, 40), stale ? C.muted : C.fg, `${n} on`, 700)
    + text(103, snug(cutTo(f.name, 14), 19), BLUE, cutTo(f.name, 14), 700) + text(128, snug(foot, 17), C.muted, foot), playing > 0);
}

module.exports = { steamKey };
