'use strict';
// Pixel-art scenes for the folder keys, as animated GIFs. Drawn on a 36x36
// grid: one cell is exactly 2x2 pixels on a 72 px Stream Deck key.
const fs = require('node:fs');
const path = require('node:path');

const N = 36;
const SCALE = 4;
const OUT = path.join(__dirname, '..', 'icons', 'pastas');

class Canvas {
  constructor(bg) {
    this.c = Array.from({ length: N * N }, () => bg);
  }
  px(x, y, color) {
    if (x >= 0 && y >= 0 && x < N && y < N && color) this.c[y * N + x] = color;
  }
  rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, color);
  }
  // rows of characters, each looked up in map; '.' is transparent
  art(x, y, rows, map) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => this.px(x + i, y + j, map[ch])));
  }
  disc(cx, cy, r, color) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.hypot(x - cx, y - cy) <= r) this.px(x, y, color(x - cx, y - cy));
  }
}

const FONT = {
  A: '010101111101101', D: '110101101101110', L: '100100100100111', U: '101101101101111', C: '011100100100011', E: '111100110100111', F: '111100110100100', 1: '010110010010111', G: '011100101101011', I: '111010010010111',
  J: '001001001101010', N: '10011101101110011001', 'Á': '010101111101101', M: '1000111011101011000110001', O: '111101101101111', P: '110101110100100', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', 'Ó': '111101101101111',
};

function label(cv, str, color, back) {
  cv.rect(0, 28, N, 8, back);
  const wide = (ch) => FONT[ch].length / 5;
  let x = Math.floor((N - [...str].reduce((sum, ch) => sum + wide(ch) + 1, -1)) / 2);
  for (const ch of str) {
    [...FONT[ch]].forEach((b, i) => b === '1' && cv.px(x + (i % wide(ch)), 30 + Math.floor(i / wide(ch)), color));
    if ('ÓÁ'.includes(ch)) cv.px(x + 2, 28, color);
    x += wide(ch) + 1;
  }
}

function pc(f) {
  const cv = new Canvas('#0B2233');
  cv.rect(3, 0, 30, 28, '#0E3044');
  cv.rect(6, 0, 24, 28, '#134058');
  const glow = ['#3DE8E0', '#5CA8FF', '#B07BFF', '#FF6FC8'];
  // case, glass and feet
  cv.rect(8, 2, 20, 23, '#C9D6E6');
  cv.rect(9, 3, 18, 21, '#1A2238');
  cv.rect(27, 3, 1, 22, '#8396B3');
  cv.rect(10, 25, 4, 2, '#8396B3');
  cv.rect(22, 25, 4, 2, '#8396B3');
  const fan = (cx, cy, turn) => cv.disc(cx, cy, 4.6, (dx, dy) => {
    const r = Math.hypot(dx, dy);
    const a = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1;
    if (r > 3.5) return glow[Math.floor(a * 4 + f / 2 + turn) % 4];
    if (r < 1) return '#F4F8FF';
    return (a * 4 + (f % 4) / 4) % 1 < 0.5 ? '#6F82A8' : '#26304C';
  });
  fan(14, 8, 0);
  fan(14, 18, 2);
  // motherboard side: memory sticks and a graphics card
  [21, 23, 25].forEach((x, i) => {
    cv.rect(x, 5, 1, 7, '#4A5A7D');
    cv.px(x, 5 + ((f + i * 2) % 7), glow[i]);
  });
  cv.rect(20, 15, 7, 4, '#4A5A7D');
  cv.rect(20, 16, 7, 1, glow[Math.floor(f / 2) % 4]);
  cv.rect(21, 21, 5, 1, '#33405F');
  label(cv, 'PC', '#BFF7F3', '#081824');
  return cv;
}

const ROCKET = [
  '....w....',
  '...www...',
  '..wwwws..',
  '..wwwws..',
  '.wwwwwss.',
  '.wwkkwss.',
  '.wkbbkss.',
  '.wkbbkss.',
  '.wwkkwss.',
  '.wwwwwss.',
  'ywwwwwssy',
  'yywwwssyy',
  'yy.ggg.yy',
];

function projects(f) {
  const cv = new Canvas('#1B1340');
  cv.rect(0, 10, N, 18, '#2A1B5C');
  cv.rect(0, 18, N, 10, '#3E2780');
  for (let x = 0; x < N; x += 2) {
    cv.px(x, 10, '#1B1340');
    cv.px(x + 1, 18, '#2A1B5C');
  }
  // stars drift down as the rocket climbs
  [[3, 2], [30, 5], [7, 12], [27, 15], [32, 21], [2, 20], [24, 1], [9, 6]].forEach(([x, y], i) => cv.px(x, (y + f * (i % 2 ? 2 : 1)) % 28, i % 3 ? '#8F7BE8' : '#FFFFFF'));
  // moon
  cv.disc(29, 6, 3.4, (dx) => (dx < -1 ? '#FFF3C4' : '#F2D98A'));
  const y = 3 + [0, 0, 1, 1, 0, 0, 1, 1][f];
  cv.art(13, y, ROCKET, { w: '#F7F4FF', s: '#B9AEDF', k: '#5B45B8', b: '#6BE3FF', y: '#FFC93C', g: '#6D5AA8' });
  const flame = [['ooooo', '.yyy.', '.yyy.', '..y..'], ['.ooo.', 'oyyyo', '.yyy.', '..o..', '..y..']][f % 2];
  cv.art(15, y + 13, flame, { o: '#FF5D8F', y: '#FFE066' });
  // launch smoke
  [[6, 27, 4], [12, 27, 3], [18, 28, 3], [24, 27, 3], [30, 27, 4]].forEach(([x, cy, r], i) => cv.disc(x, cy + ((f + i) % 4 < 2 ? 0 : 1), r, (dx, dy) => (dy < -1 ? '#E6DEFF' : '#A996E6')));
  label(cv, 'PROJETOS', '#EDE7FF', '#1B1340');
  return cv;
}

const ALIEN = [['.a...a.', '..aaa..', '.a.a.a.', 'aaaaaaa', 'a.aaa.a', '..a.a..'], ['.a...a.', 'a.aaa.a', 'aa.a.aa', 'aaaaaaa', '..aaa..', '.a...a.']];

function games(f) {
  const cv = new Canvas('#0C2B22');
  // carpet of an arcade
  for (let y = 0; y < 28; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < N; x += 4) cv.px(x, y, '#1C5240');
  cv.rect(0, 23, N, 5, '#123D30');
  // cabinet
  cv.rect(8, 1, 20, 26, '#B8322F');
  cv.rect(9, 1, 18, 26, '#E8483F');
  cv.rect(9, 2, 18, 4, '#FFD23F');
  [11, 14, 17, 20, 23].forEach((x, i) => cv.rect(x, 3, 2, 2, (i + Math.floor(f / 2)) % 2 ? '#FFFFFF' : '#E8483F'));
  // screen
  cv.rect(10, 7, 16, 11, '#2A1010');
  cv.rect(11, 8, 14, 9, '#0A1F2B');
  const ax = 13 + [0, 1, 2, 3, 3, 2, 1, 0][f];
  cv.art(ax, 8, ALIEN[f % 2], { a: '#7CFF6B' });
  cv.px(17, 15 - (f % 4), '#FFFFFF');
  cv.rect(16, 16, 3, 1, '#5CE1FF');
  // control panel: stick and buttons
  cv.rect(7, 19, 22, 4, '#FFD23F');
  cv.rect(7, 22, 22, 1, '#C9971A');
  const lean = [0, 0, 1, 1, 1, 1, 0, 0][f];
  cv.rect(12, 18, 1, 3, '#33261A');
  cv.rect(11 + lean, 17, 2, 2, '#FFFFFF');
  cv.rect(19, 20, 2, 1, f % 4 === 0 ? '#FFFFFF' : '#2F7BFF');
  cv.rect(23, 20, 2, 1, f % 4 === 2 ? '#FFFFFF' : '#1FAE5A');
  cv.rect(15, 24, 6, 2, '#7D1F1E');
  cv.px(18, 24, '#FFD23F');
  label(cv, 'JOGOS', '#FFE58A', '#071D17');
  return cv;
}

const HEART = ['.hh.hh.', 'hhhhhhh', 'hhhhhhh', '.hhhhh.', '..hhh..', '...h...'];

function memory(f) {
  const cv = new Canvas('#3B0F2B');
  for (let y = 0; y < 28; y++) for (let x = 0; x < N; x++) if ((x + y) % 6 === 0) cv.px(x, y, '#4C1638');
  // w: how wide the card is drawn, as it turns
  const card = (cx, y, w, front) => {
    const x = cx - Math.floor(w / 2);
    cv.rect(x + 1, y + 2, w, 19, '#23081A');
    cv.rect(x, y, w, 19, '#FFF6EC');
    if (w < 9) return cv.rect(x + 1, y + 1, Math.max(1, w - 2), 17, front ? '#FFE1D6' : '#E5559B');
    if (front) {
      cv.art(cx - 3, y + 6, HEART, { h: '#E8274B' });
      cv.px(cx - 1, y + 7, '#FF8FA3');
      cv.rect(x + 1, y + 2, 2, 2, '#E8274B');
      cv.rect(x + w - 3, y + 15, 2, 2, '#E8274B');
    } else {
      cv.rect(x + 1, y + 1, w - 2, 17, '#D63B86');
      for (let j = 0; j < 15; j++) for (let i = 0; i < w - 4; i++) if ((i + j) % 4 === 0 || (i - j + 40) % 4 === 0) cv.px(x + 2 + i, y + 2 + j, '#FF9CCB');
    }
  };
  card(10, 5, 13, true);
  // the other card turns over, shows its pair, then turns back
  const [w, front] = [[13, false], [13, false], [7, false], [3, true], [13, true], [13, true], [13, true], [5, false]][f];
  card(25, 3, w, front);
  if (w === 13 && front) [[17, 2], [33, 1], [17, 24]].forEach(([x, y]) => {
    cv.px(x, y, '#FFE066');
    cv.px(x - 1, y + 1, '#FFE066');
    cv.px(x + 1, y + 1, '#FFE066');
    cv.px(x, y + 2, '#FFE066');
  });
  label(cv, 'MEMÓRIA', '#FFD3E8', '#260819');
  return cv;
}

// Clawd at his desk at dusk: code scrolls on the laptop, the coffee steams.
function claude(f) {
  const cv = new Canvas('#5A2418');
  cv.rect(0, 8, N, 7, '#7A3220');
  cv.rect(0, 15, N, 8, '#A4482B');
  for (let x = 0; x < N; x += 2) {
    cv.px(x, 8, '#5A2418');
    cv.px(x + 1, 15, '#7A3220');
  }
  // the Claude spark as a setting sun
  const rays = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
  rays.forEach(([dx, dy], i) => {
    const long = (i + Math.floor(f / 2)) % 2 ? 4 : 6;
    for (let r = 1; r <= (dx && dy ? long - 1 : long); r++) cv.px(28 + dx * r, 8 + dy * r, r < 3 ? '#FFE3B0' : '#FFB878');
  });
  cv.px(28, 8, '#FFF6E0');
  // Clawd
  const y = 9 + (f % 4 < 2 ? 0 : 1);
  const blink = f === 6;
  cv.rect(7, y, 16, 10, '#D97757');
  cv.rect(5, y + 4, 2, 3, '#D97757');
  cv.rect(23, y + 4, 2, 3, '#D97757');
  cv.rect(7, y + 9, 16, 1, '#B85C3E');
  [10, 18].forEach((x) => cv.rect(x, y + (blink ? 4 : 2), 2, blink ? 1 : 4, '#1F1E1D'));
  // laptop seen from behind the screen, with code on it
  cv.rect(9, 17, 13, 7, '#C9D6E6');
  cv.rect(10, 18, 11, 5, '#16202E');
  const code = [[5, '#7CFF9B'], [8, '#6CB6FF'], [3, '#FFC93C'], [7, '#FF8FB8']];
  [0, 1].forEach((i) => {
    const [w, c] = code[(i + Math.floor(f / 2)) % 4];
    cv.rect(11, 19 + i * 2, w, 1, c);
  });
  // desk and coffee
  cv.rect(0, 24, N, 4, '#3A1A12');
  cv.rect(0, 24, N, 1, '#6B3423');
  cv.rect(27, 20, 5, 4, '#F4EEE4');
  cv.px(32, 21, '#F4EEE4');
  cv.px(32, 22, '#F4EEE4');
  cv.rect(27, 20, 5, 1, '#5B3422');
  [[28, 0], [30, 2]].forEach(([x, k]) => cv.px(x + ((f + k) % 4 < 2 ? 0 : 1), 18 - ((f + k) % 3), '#FFE9D6'));
  label(cv, 'CLAUDE', '#FFE3CF', '#2B110B');
  return cv;
}

// A racing car seen from behind on the straight, sparks under the floor.
const RACER = [
  '...rrrrrrrrrrrr...',
  '...rwwwwwwwwwwr...',
  '...r....kk....r...',
  '...r...rkkr...r...',
  '.......rrrr.......',
  'kkkk..rrrrrr..kkkk',
  'kddk.rrrwwrrr.kddk',
  'kddkrrrrwwrrrrkddk',
  'kddkddddyyddddkddk',
  'kddk.rrrrrrrr.kddk',
  'kkkk..k.kk.k..kkkk',
];

function racing(f) {
  const cv = new Canvas('#5CB8F2');
  cv.rect(0, 0, N, 5, '#2F8FD8');
  cv.disc(29, 4, 2.6, () => '#FFE9A8');
  // grandstand with the crowd, then the grass
  cv.rect(0, 7, N, 5, '#33405F');
  for (let x = 0; x < N; x += 1) if (x % 3 !== 2) cv.px(x, 8 + ((x + f) % 2), ['#FFD23F', '#FFFFFF', '#E5334B'][(x * 7) % 3]);
  cv.rect(0, 12, N, 16, '#2E9E4F');
  // the track widens toward the viewer, its kerbs running back
  for (let y = 12; y < 28; y++) {
    const half = 3 + (y - 12) * 1.05;
    const near = Math.floor((y * y) / 60 - f) & 1;
    for (let x = 0; x < N; x++) {
      const d = Math.abs(x - 17.5);
      if (d < half) cv.px(x, y, '#4A4D57');
      else if (d < half + 1 + (y - 12) / 7) cv.px(x, y, near ? '#FFFFFF' : '#E5334B');
    }
    if ((y + 8 - f) % 4 < 2) cv.rect(17, y, 2, 1, '#E8E8E8');
  }
  const y = 15 + (f % 4 === 1 ? 1 : 0);
  cv.rect(9, 26, 18, 1, '#2C2E35');
  cv.art(9, y, RACER, { r: '#E5334B', w: '#FFFFFF', k: '#16171C', d: '#33353D', y: f % 2 ? '#FF3B30' : '#7D1F1E' });
  [[14, 0], [20, 3], [17, 5]].forEach(([x, k]) => {
    if ((f + k) % 3 === 0) return;
    cv.px(x + ((f + k) % 2), 26 + ((f + k) % 2), '#FFE066');
    cv.px(x + 2 - ((f * k) % 3), 27, '#FF9F1C');
  });
  label(cv, 'F1', '#FFFFFF', '#7A1020');
  return cv;
}

// Clawd shows a chart: the columns move and a line climbs over them.
function stats(f) {
  const cv = new Canvas('#0E2A47');
  for (let x = 0; x < N; x += 6) cv.rect(x, 0, 1, 28, '#143659');
  for (let y = 3; y < 28; y += 6) cv.rect(0, y, N, 1, '#143659');
  // board
  cv.rect(12, 2, 23, 21, '#C9D6E6');
  cv.rect(13, 3, 21, 19, '#12203A');
  const heights = [5, 8, 6, 11, 14];
  const colors = ['#5CA8FF', '#3FC9C9', '#6FBF73', '#FFC93C', '#FF8A5C'];
  heights.forEach((h, i) => {
    const tall = h + [0, 1, 2, 1, 0, -1, -2, -1][(f + i * 3) % 8];
    cv.rect(14 + i * 4, 21 - tall, 3, tall, colors[i]);
    cv.rect(14 + i * 4, 21 - tall, 3, 1, '#FFFFFF');
  });
  // the newest point blinks
  cv.px(31, 4, f % 2 ? '#FFFFFF' : '#FF5D8F');
  cv.rect(15, 23, 1, 4, '#8396B3');
  cv.rect(31, 23, 1, 4, '#8396B3');
  cv.rect(0, 26, N, 2, '#0A1D33');
  // Clawd, with a pointer
  const y = 15 + (f % 4 < 2 ? 0 : 1);
  cv.rect(1, y, 10, 7, '#D97757');
  [2, 4, 7, 9].forEach((x) => cv.rect(x, y + 7, 1, 26 - y - 7, '#D97757'));
  [3, 8].forEach((x) => cv.rect(x, y + (f === 5 ? 3 : 2), 1, f === 5 ? 1 : 2, '#1F1E1D'));
  const up = [0, 1, 2, 3, 3, 2, 1, 0][f];
  for (let i = 0; i < 5; i++) cv.px(11 + i, y + 3 - Math.floor((i * (2 + up)) / 4), '#FFE9A8');
  label(cv, 'ANÁLISES', '#DDEBFF', '#081828');
  return cv;
}

// Standard GIF LZW.
function lzw(pixels, min) {
  const out = [];
  let bits = 0;
  let count = 0;
  let size = min + 1;
  const clear = 1 << min;
  let dict = new Map();
  let next = clear + 2;
  const put = (code) => {
    bits |= code << count;
    count += size;
    while (count >= 8) {
      out.push(bits & 255);
      bits >>>= 8;
      count -= 8;
    }
  };
  put(clear);
  let cur = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = cur * 256 + pixels[i];
    if (dict.has(key)) {
      cur = dict.get(key);
      continue;
    }
    put(cur);
    if (next === 4096) {
      put(clear);
      dict = new Map();
      next = clear + 2;
      size = min + 1;
    } else {
      if (next === 1 << size) size += 1;
      dict.set(key, next);
      next += 1;
    }
    cur = pixels[i];
  }
  put(cur);
  put(clear + 1);
  if (count) out.push(bits & 255);
  return out;
}

function gif(frames, delayCs) {
  const palette = [...new Set(frames.flatMap((f) => f.c))];
  let min = 2;
  while (1 << min < palette.length) min += 1;
  if (min > 8) throw new Error('too many colours');
  const index = new Map(palette.map((c, i) => [c, i]));
  const px = N * SCALE;
  const w16 = (n) => [n & 255, n >> 8];
  const table = [];
  for (let i = 0; i < 1 << min; i++) table.push(...(palette[i] || '#000000').slice(1).match(/../g).map((h) => parseInt(h, 16)));
  const bytes = [...Buffer.from('GIF89a'), ...w16(px), ...w16(px), 0xf0 | (min - 1), 0, 0, ...table];
  bytes.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (const f of frames) {
    const pixels = [];
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) pixels.push(index.get(f.c[Math.floor(y / SCALE) * N + Math.floor(x / SCALE)]));
    bytes.push(0x21, 0xf9, 4, 4, ...w16(delayCs), 0, 0, 0x2c, 0, 0, 0, 0, ...w16(px), ...w16(px), 0, min);
    const data = lzw(pixels, min);
    for (let i = 0; i < data.length; i += 255) {
      const part = data.slice(i, i + 255);
      bytes.push(part.length, ...part);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return Buffer.from(bytes);
}

const scenes = { claude: [claude, 16], pc: [pc, 14], projects: [projects, 14], games: [games, 18], memory: [memory, 32], racing: [racing, 8], stats: [stats, 14] };
for (const [name, [draw, delay]] of Object.entries(scenes)) {
  const buf = gif(Array.from({ length: 8 }, (_, f) => draw(f)), delay);
  fs.writeFileSync(path.join(OUT, `${name}.gif`), buf);
  console.log(`${name}.gif ${buf.length}`);
}
