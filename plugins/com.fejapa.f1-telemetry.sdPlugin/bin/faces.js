'use strict';
const { C, svg, text, rect, snug, cutTo } = require('./lib/draw');

const stroke = (d, w, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const TYRES = { S: ['#E5334B', 'macio'], M: ['#F5C518', 'médio'], H: ['#F4F4F0', 'duro'], I: ['#3FBF5F', 'intermed.'], W: ['#3E8BFF', 'chuva'] };
const fmtLap = (ms, digits) => {
  const unit = 10 ** (3 - digits);
  const t = Math.floor(ms / unit) * unit; // the clock of a lap is cut, not rounded
  return `${Math.floor(t / 60e3)}:${((t % 60e3) / 1000).toFixed(digits).padStart(digits + 3, '0')}`;
};
const gap = (ms) => (ms >= 60e3 ? `+${fmtLap(ms, 1)}` : `+${(ms / 1000).toFixed(ms < 10e3 ? 3 : 1)}`);
const heatColor = (t) => (t < 75 ? C.blue : t <= 105 ? C.green : t <= 115 ? C.amber : C.red);
const wearColor = (w) => (w >= 60 ? C.red : w >= 35 ? C.amber : C.green);

const F1 = {
  pos: (g) => (g.pos === undefined ? null : g.trial ? [C.blue, 'CONTRA-RELÓGIO', `V${g.lap}`, 'volta'] : [g.grid && g.grid > g.pos ? C.green : g.grid && g.grid < g.pos ? C.red : C.blue, 'POSIÇÃO', `P${g.pos}`, `volta ${g.lap}${g.laps > 1 ? `/${g.laps}` : ''}`]),
  gap: (g) => (g.pos === undefined ? null : g.trial ? [C.muted, 'À FRENTE', '--', 'contra-relógio'] : g.pos === 1 ? [C.green, 'À FRENTE', 'LÍDER', ''] : [g.front && g.front < 1000 ? C.green : C.blue, 'À FRENTE', g.front ? gap(g.front) : '--', g.leader ? `líder ${gap(g.leader)}` : '']),
  lap: (g) => (g.time === undefined ? null : [g.invalid ? C.red : C.purple, 'VOLTA', fmtLap(g.time, 1), g.invalid ? 'anulada' : g.penalty ? `punição ${g.penalty}s` : '']),
  last: (g) => {
    if (g.last === undefined) return null;
    if (!g.last) return [C.purple, 'ÚLTIMA', '--', ''];
    if (g.last === g.struck) return [C.red, 'ÚLTIMA', fmtLap(g.last, 3), 'anulada'];
    return [g.last === g.best ? C.green : C.purple, 'ÚLTIMA', fmtLap(g.last, 3), g.last === g.best ? 'a melhor' : g.best ? `melhor ${fmtLap(g.best, 3)}` : ''];
  },
  speed: (g) => (g.speed === undefined ? null : [g.limiter ? C.amber : C.blue, 'VELOCIDADE', g.speed, g.limiter ? 'limitador' : 'km/h']),
  fuel: (g) => (g.fuel === undefined ? null : [g.fuel < 0 ? C.red : g.fuel < 0.3 ? C.amber : C.green, 'COMBUSTÍVEL', `${g.fuel < 0 ? '−' : '+'}${Math.abs(g.fuel).toFixed(1).replace('.', ',')}`, g.fuel < 0 ? 'vai faltar' : 'voltas de sobra']),
};

// One key. g: f1.car; live: its data is arriving; playing: some is;
// wear: the wheels show their wear instead of the heat.
function f1Key(view, g, { live = true, playing = live, frame = 0, wear = false } = {}) {
  const blink = frame % 6 < 3;
  const wait = (name) => svg(text(30, snug(name, 19), C.muted, name, 700) + text(90, 44, C.muted, '--', 700));
  // Why nothing comes is told on every key; the wait for the game, on the gear.
  const fault = { port: ['porta em uso', cutTo(g.holder || 'outro programa', 18)], error: ['não deu para', 'ouvir o jogo'], format: ['outro formato', 'use 2025 ou 2026'] }[g.fault];
  if (!playing && (fault || view === 'gear')) {
    const [a, b] = fault || ['esperando', 'o jogo'];
    return svg(text(56, 38, '#E5334B', 'F1 25', 700) + text(94, 18, C.fg, a) + text(118, snug(b, 16), C.muted, b));
  }
  if (view === 'gear') {
    if (!live || g.gear === undefined) return wait('MARCHA');
    const n = Math.round((g.revs / 100) * 10); // ten lights, as on the wheel
    const lights = Array.from({ length: 10 }, (_, i) => rect(4 + i * 13.8, 6, 11.5, 13, i >= n ? '#3A3936' : i < 4 ? C.green : i < 8 ? C.red : C.purple)).join('');
    return svg((g.revs >= 95 && blink ? rect(0, 0, 144, 144, C.purple, 0.55) : '') + lights + text(124, 118, C.fg, g.gear < 0 ? 'R' : g.gear || 'N', 700));
  }
  if (view === 'flag') {
    const [color, a, b] = !live ? [C.muted, 'PISTA', '--'] : g.red ? [C.red, 'BANDEIRA', 'VERMELHA'] : g.safety === 'sc' ? [C.amber, 'SAFETY', 'CAR'] : g.safety === 'vsc' ? [C.amber, 'SAFETY CAR', 'VIRTUAL'] : g.flag === 'yellow' ? [C.amber, 'BANDEIRA', 'AMARELA']
      : g.flag === 'blue' ? [C.blue, 'BANDEIRA', 'AZUL'] : g.pit ? [C.purple, 'NO', 'BOX'] : g.safety === 'formation' ? [C.blue, 'VOLTA DE', 'FORMAÇÃO'] : !g.flag || !g.safety || g.doubt ? [C.muted, 'PISTA', '--']
        : g.flag === 'green' ? [C.green, 'PISTA', 'LIVRE'] : [C.green, 'SEM', 'BANDEIRA'];
    const loud = live && (g.red || ['sc', 'vsc'].includes(g.safety) || g.flag === 'yellow' || g.flag === 'blue');
    return svg(rect(0, 0, 144, 144, color, !live ? 0.05 : loud ? (blink ? 0.85 : 0.3) : 0.3) + text(66, snug(a, 26), C.fg, a, 700) + text(100, snug(b, 28), C.fg, b, 700));
  }
  if (view === 'tyre') {
    if (!live || !g.compound) return wait('PNEU');
    const [color, name] = TYRES[g.compound] || [C.muted, 'pneu'];
    const worst = g.wear ? Math.max(...g.wear) : null;
    return svg(`<circle cx="72" cy="50" r="36" fill="none" stroke="${color}" stroke-width="11"/>` + text(64, 40, color, g.compound, 700)
      + text(112, snug(`${name} ${g.age}v`, 19), C.fg, `${name} ${g.age}v`, 700) + (worst === null ? '' : text(135, 18, wearColor(worst), `gasto ${Math.round(worst)}%`, 700)));
  }
  if (view === 'wheels') {
    const values = wear ? g.wear : g.heat;
    if (!live || !values) return wait(wear ? 'DESGASTE' : 'PNEUS °C');
    const at = [[8, 76], [76, 76], [8, 8], [76, 8]]; // front wheels on top
    return svg(values.map((v, i) => `<rect x="${at[i][0]}" y="${at[i][1]}" width="60" height="60" rx="12" fill="${(wear ? wearColor : heatColor)(v)}" fill-opacity="0.45"/>` + text(at[i][1] + 39, 26, C.fg, `${Math.round(v)}${wear ? '%' : '°'}`, 700, at[i][0] + 30)).join(''));
  }
  if (view === 'ers') {
    if (!live || g.ers === undefined) return wait('BATERIA');
    const h = Math.round((144 * g.ers) / 100);
    const mode = ['guardando', 'médio', 'volta rápida', 'ultrapassar'][g.mode] || '';
    return svg(rect(0, 144 - h, 144, h, g.mode === 3 ? C.purple : g.ers < 20 ? C.red : C.amber, 0.45) + text(30, 20, C.muted, 'BATERIA', 700) + text(88, 46, C.fg, `${Math.round(g.ers)}%`, 700) + text(126, snug(mode, 18), C.fg, mode));
  }
  if (view === 'wing') {
    const name = g.rules26 ? 'ASA ATIVA' : 'DRS';
    if (!live || g.drs === undefined) return wait(name);
    const on = g.rules26 ? g.aero : g.drs;
    const ready = g.rules26 ? g.aeroReady : g.drsReady;
    const extra = !g.rules26 ? '' : g.boost ? 'ultrapassagem!' : g.boostReady ? 'ultrap. pronta' : '';
    const word = on ? 'ABERTA' : ready ? 'PRONTA' : 'FECHADA';
    return svg(rect(0, 0, 144, 144, on || ready ? C.green : C.muted, on ? 0.75 : ready ? (blink ? 0.45 : 0.15) : 0.08) + text(30, 20, on || ready ? C.fg : C.muted, name, 700)
      + stroke(on ? 'M36 60 H108' : 'M36 72 L108 48', 9, C.fg) + stroke('M36 84 H108', 9, C.fg) + text(112, snug(word, 22), C.fg, word, 700) + text(134, snug(extra, 16), C.fg, extra));
  }
  if (view === 'damage') {
    if (!live || !g.damage) return wait('DANOS');
    if (g.broken) return svg(rect(0, 0, 144, 144, C.red, blink ? 0.6 : 0.35) + text(30, 20, C.muted, 'DANOS', 700) + text(88, 34, C.fg, 'FALHA', 700) + text(126, snug(g.broken, 20), C.fg, g.broken));
    const [part, pct] = Object.entries(g.damage).sort((x, y) => y[1] - x[1])[0];
    if (!pct) return svg(rect(0, 0, 144, 144, C.green, 0.15) + text(30, 20, C.muted, 'DANOS', 700) + text(84, 34, C.green, 'nenhum', 700) + text(122, 17, C.muted, 'fora os pneus'));
    return svg(rect(0, 0, 144, 144, wearColor(pct), 0.35) + text(30, 20, C.muted, 'DANOS', 700) + text(88, 46, C.fg, `${pct}%`, 700) + text(126, snug(part, 20), C.fg, part));
  }
  const names = { pos: 'POSIÇÃO', gap: 'À FRENTE', lap: 'VOLTA', last: 'ÚLTIMA', speed: 'VELOCIDADE', fuel: 'COMBUSTÍVEL' };
  const face = live && F1[view] && F1[view](g);
  if (!face) return wait(names[view] || 'F1 25');
  const [color, name, big, foot] = face;
  return svg(rect(0, 0, 144, 144, color, 0.18) + rect(0, 0, 144, 5, color) + text(32, snug(name, 19), C.muted, name, 700) + text(88, snug(String(big), 50), C.fg, big, 700) + text(126, snug(foot, 18), C.muted, foot));
}
const F1_VIEWS = ['pos', 'flag', 'lap', 'gap', 'tyre', 'speed', 'gear', 'ers', 'wing', 'wheels', 'fuel', 'last', 'damage'];

module.exports = { f1Key, F1_VIEWS };
