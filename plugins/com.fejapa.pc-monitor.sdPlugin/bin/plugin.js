'use strict';
// GPU, VRAM, CPU and RAM on keys. A press swaps the reading for its graph.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { sample, forgetOld, read, stopHeat } = require('./sensors');
const { pcKey, pcAllKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.pc-monitor.');
const SENSOR_MS = 3e3;
const HOT_CPU = [78, 88]; // degrees

// Up to one decimal, with the comma used in Portuguese.
const gb = (n) => (n >= 100 ? n.toFixed(0) : n.toFixed(1)).replace('.', ',');

// One reading for its key. degrees: the processor as a temperature, if known.
function reading(view, degrees = false) {
  const { cpu, heat, ram, gpu, history } = sample;
  if (view === 'cpu') {
    const r = { label: 'CPU', big: '...', foot: '', pct: 0, hot: [70, 90] };
    if (degrees && heat) return { ...r, big: `${Math.round(heat.temp)}°`, pct: heat.temp, hot: HOT_CPU };
    if (cpu === null) return r;
    Object.assign(r, { big: `${Math.round(cpu)}%`, foot: `pico ${Math.round(Math.max(...history.cpu))}%`, pct: cpu });
    return heat ? { ...r, foot: `${Math.round(heat.temp)}°${heat.watts ? ` ${Math.round(heat.watts)}W` : ''}`, hot: HOT_CPU, level: heat.temp } : r;
  }
  if (view === 'ram') {
    const r = { label: 'RAM', big: '...', foot: '', pct: 0, hot: [75, 90] };
    if (!ram) return r;
    const pct = (100 * ram.used) / ram.total;
    return { ...r, big: `${Math.round(pct)}%`, foot: `${gb(ram.used / 2 ** 30)} de ${Math.round(ram.total / 2 ** 30)} GB`, pct };
  }
  const r = { label: view === 'vram' ? 'VRAM' : 'GPU', big: '--', foot: 'sem dados', pct: 0, hot: [70, 80] };
  if (!gpu) return gpu === undefined ? { ...r, big: '...', foot: '' } : r;
  if (view === 'vram') {
    const pct = (100 * gpu.used) / gpu.total;
    return { ...r, big: `${Math.round(pct)}%`, foot: `${gb(gpu.used / 1024)} de ${Math.round(gpu.total / 1024)} GB`, pct, hot: [75, 92] };
  }
  return { ...r, big: `${Math.round(gpu.temp)}°`, foot: `${Math.round(gpu.use)}%${gpu.watts === null ? ' de uso' : ` ${Math.round(gpu.watts)}W`}`, pct: gpu.temp };
}

// Without a graphics card to read there is no graph of it either.
const graphOf = (view) => (sample.gpu || !['gpu', 'vram'].includes(view) ? sample.history[view] : []);

function face({ settings: { view = 'gpu', graph } }) {
  forgetOld();
  // The graph of the processor is of its use, so the number beside it is too.
  if (view === 'all') return pcAllKey(['gpu', 'cpu', 'ram'].map((v) => ({ ...reading(v, !graph), history: graph ? graphOf(v) : null })));
  return pcKey(reading(view), graph ? graphOf(view) : null);
}

const showsHeat = () => [...deck.keys.values()].some((k) => ['cpu', 'all'].includes(k.settings.view));
const tidy = () => showsHeat() || stopHeat();

let sensing = false;
async function tick() {
  if (sensing || !deck.keys.size) return;
  sensing = true;
  try {
    await read(showsHeat());
    deck.drawAll();
  } finally {
    sensing = false;
  }
}

deck.run({ face, appear: tick, disappear: tidy, settings: tidy, press: (context) => deck.flip(context, 'graph') });
setInterval(tick, SENSOR_MS);
