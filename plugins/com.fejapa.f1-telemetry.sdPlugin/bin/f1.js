'use strict';
// Live data from F1 25, which sends it over UDP to this computer while the
// person drives (game settings, telemetry). Formats 2025 and 2026: a header of
// 29 bytes, then the same block for each car. Only listens, on this PC alone,
// and only while no other program does: Windows would hand the data to just one.
const dgram = require('node:dgram');
const { run } = require('./lib/system');

const PORT = 20777;
const HEADER = 29;
const LIVE_MS = 3000; // quiet for this long: the game was paused or closed
const ERS_FULL = 4e6; // joules
const COMPOUNDS = { 16: 'S', 17: 'M', 18: 'H', 7: 'I', 8: 'W' };
// Without an entry the state is not known, and is not shown as a clear track.
const FLAGS = { 0: 'none', 1: 'green', 2: 'blue', 3: 'yellow' };
const SAFETY = { 0: 'none', 1: 'sc', 2: 'vsc', 3: 'formation' };
const RED_OVER = ['SSTA', 'SEND', 'STLG', 'LGOT']; // events after which a red flag no longer holds
const RESUME = 3; // of the safety car event: the race goes on
const GAME = /^F1_?\d\d/i; // F1_25.exe, which may send from the same port
const MISSES = 3;
const TIME_TRIAL = 18;
// The packet each view of the panel lives on.
const PACKET = { pos: 2, lap: 2, gap: 2, last: 2, speed: 6, gear: 6, wheels: 6, wear: 10, flag: 7, tyre: 7, ers: 7, fuel: 7, damage: 10, drs: 6, wing: 16 };
// Bytes per car, by packet: [2025, 2026].
const SIZE = { 2: [57, 57], 6: [60, 59], 7: [55, 59], 10: [46, 46], 16: [0, 10] };

const car = { seen: {}, session: '', format: 0, fault: '' };
let socket = null;
let wanted = false;
let looking = false;
let missed = 0; // checks of the port in a row that failed

function reset(session) {
  for (const k of Object.keys(car)) delete car[k];
  Object.assign(car, { seen: {}, session, format: 0, fault: '' });
}

const four = (read, at, step) => [0, 1, 2, 3].map((i) => read(at + i * step)); // rear left, rear right, front left, front right

// Takes one packet in; false when it is not one of those used here.
function take(b, now = Date.now()) {
  if (b.length < HEADER) return false;
  const format = b.readUInt16LE(0);
  if (format !== 2025 && format !== 2026) {
    if (format > 2017 && format < 2100) Object.assign(car, { fault: 'format', formatAt: now });
    return false;
  }
  const id = b[6];
  const session = b.readBigUInt64LE(7).toString();
  if (session !== car.session) reset(session);
  Object.assign(car, { format, fault: '' });
  if (id === 1) {
    if (b.length < HEADER + 125) return false;
    car.seen[id] = now;
    // A red flag that was not heard of: the track may be closed, until a lap
    // is done.
    const reds = b.length > HEADER + 678 ? b[HEADER + 678] : 0;
    if (reds > (car.reds || 0)) Object.assign(car, { reds, doubt: !car.red });
    Object.assign(car, { laps: b[HEADER + 3], trial: b[HEADER + 6] === TIME_TRIAL, safety: SAFETY[b[HEADER + 124]] });
    return true;
  }
  if (id === 3) {
    const code = b.toString('latin1', HEADER, HEADER + 4);
    if (code === 'RDFL') Object.assign(car, { red: true, boxed: false, reds: (car.reds || 0) + (car.doubt ? 0 : 1), doubt: false });
    else if (RED_OVER.includes(code) || (code === 'SCAR' && b[HEADER + 5] === RESUME)) Object.assign(car, { red: false, doubt: false });
    return true;
  }
  if (id === 11) {
    // The laps of one car: 7 bytes, then 14 for each lap, the one under way last.
    if (b.length < HEADER + 7 + 1400 || b[HEADER] !== b[27]) return false;
    const lap = (n) => HEADER + 7 + (n - 1) * 14;
    const count = Math.min(b[HEADER + 1], 100);
    const best = b[HEADER + 3];
    car.best = best >= 1 && best <= count ? b.readUInt32LE(lap(best)) : 0;
    car.struck = 0; // the last lap, when the game does not count it
    for (let n = count; n >= 1; n--) {
      const time = b.readUInt32LE(lap(n));
      if (!time) continue;
      if (!(b[lap(n) + 13] & 1)) car.struck = time;
      break;
    }
    return true;
  }
  const size = SIZE[id] && SIZE[id][format - 2025];
  const o = HEADER + b[27] * size;
  if (!size || b[27] >= (format === 2026 ? 24 : 22) || b.length < o + size) return false;
  car.seen[id] = now;
  const float = (at) => {
    const n = b.readFloatLE(o + at);
    return Number.isFinite(n) ? n : undefined;
  };
  const word = (at) => b.readUInt16LE(o + at);
  if (id === 2) {
    const pit = b[o + 34];
    // Back on the track after the stop a red flag brings: it is over.
    if (car.red && pit) car.boxed = true;
    else if (car.red && car.boxed) car.red = false;
    if (car.lap && b[o + 33] > car.lap && !pit) car.doubt = false;
    Object.assign(car, { last: b.readUInt32LE(o), time: b.readUInt32LE(o + 4), front: b[o + 16] * 60e3 + word(14), leader: b[o + 19] * 60e3 + word(17), pos: b[o + 32], lap: b[o + 33], pit, invalid: b[o + 37] === 1, penalty: b[o + 38], grid: b[o + 43] });
  } else if (id === 6) {
    Object.assign(car, { speed: word(0), gear: b.readInt8(o + 15), drs: b[o + 18] === 1, revs: b[o + 19], heat: four((at) => b[o + at], 30, 1) });
  } else if (id === 7) {
    const ers = float(37);
    const flag = FLAGS[b.readInt8(o + 28)];
    Object.assign(car, {
      limiter: b[o + 4] === 1, fuel: float(13), drsReady: b[o + 22] === 1, compound: COMPOUNDS[b[o + 26]] || '?', age: b[o + 27],
      flag, ers: ers === undefined ? ers : Math.max(0, Math.min(100, (100 * ers) / ERS_FULL)), mode: b[o + 41],
    });
  } else if (id === 10) {
    const wear = four(float, 0, 4);
    car.wear = wear.includes(undefined) ? undefined : wear;
    car.broken = b[o + 44] ? 'motor quebrou' : b[o + 45] ? 'motor travou' : b[o + 35] ? 'bateria' : b[o + 34] ? 'DRS' : '';
    car.damage = { 'asa diant.': Math.max(b[o + 28], b[o + 29]), 'asa tras.': b[o + 30], assoalho: b[o + 31], difusor: b[o + 32], lateral: b[o + 33], freios: Math.max(...four((at) => b[o + at], 20, 1)), câmbio: b[o + 36], motor: b[o + 37] };
  } else Object.assign(car, { rules26: b[o + 8] === 1, aero: b[o] > 0, aeroReady: b[o + 1] === 1, boost: b[o + 5] === 1, boostReady: b[o + 4] === 1 });
  return true;
}

// The program that has the port, by name; '' for none, null when not known.
async function holder() {
  const out = await run('netstat.exe', ['-ano']);
  if (out === null) return null;
  const mine = new RegExp(`:${module.exports.PORT}$`);
  const lines = out.split('\n').map((l) => l.trim().split(/\s+/)).filter((l) => l[0] === 'UDP' && mine.test(l[1]));
  for (const pid of new Set(lines.map((l) => Number(l[l.length - 1])))) {
    if (pid === process.pid) continue;
    const task = await run('tasklist.exe', ['/FI', `PID eq ${pid}`, '/NH', '/FO', 'CSV']);
    const name = /^\s*"([^"]+)"/.exec(task || '');
    if (!name) return 'outro programa';
    if (!GAME.test(name[1])) return name[1].replace(/\.exe$/i, '');
  }
  return '';
}

// What happens from now on is not heard, so what was going on may be over.
function forget() {
  Object.assign(car, { seen: {}, doubt: !!(car.red || car.doubt), red: false, boxed: false, lap: 0 });
}

function close() {
  if (socket) socket.close();
  socket = null;
  if (car.fault === 'format') car.fault = '';
  forget();
}

// Called again now and then: leaves the port to another program that came to
// listen, and takes it once it is free.
async function start(onFault = () => {}) {
  wanted = true;
  if (looking) return;
  looking = true;
  const other = await module.exports.holder().catch(() => null);
  looking = false;
  if (!wanted) return;
  missed = other === null ? missed + 1 : 0;
  if (socket && missed && missed < MISSES) return; // a busy computer is no reason to stop
  if (other !== '') {
    close();
    Object.assign(car, { fault: other === null ? 'error' : 'port', holder: other || '' });
    onFault(other === null ? 'the port could not be checked' : `the port is in use by ${other}`);
    return;
  }
  if (car.fault === 'format' && Date.now() - car.formatAt > LIVE_MS) car.fault = ''; // the game was closed
  if (socket) return;
  const s = dgram.createSocket('udp4');
  socket = s;
  s.on('message', (b) => take(b));
  s.on('error', (e) => {
    if (socket === s) close();
    else s.close();
    Object.assign(car, { fault: ['EADDRINUSE', 'EACCES'].includes(e.code) ? 'port' : 'error', holder: '' });
    onFault(e.code || e);
  });
  s.bind({ port: module.exports.PORT, address: '127.0.0.1', exclusive: true }, () => {
    if (car.fault === 'port' || car.fault === 'error') car.fault = '';
  });
}

function stop() {
  wanted = false;
  close();
}

const fresh = (id, now) => now - (car.seen[id] || 0) < LIVE_MS;
// Whether data is arriving: any, or what one view of the panel shows.
function isLive(now = Date.now(), view = '') {
  if (!view) return Object.keys(car.seen).some((id) => fresh(id, now));
  return fresh(PACKET[view === 'wing' && !car.rules26 ? 'drs' : view], now) && (view !== 'flag' || fresh(1, now));
}

module.exports = { car, take, start, stop, holder, isLive, reset, PORT };
