'use strict';
// GPU, VRAM, CPU and RAM on keys. A press swaps the reading for its graph.
const path = require('node:path');
const { createDeck } = require('./lib/deck');
const { sample, read } = require('./sensors');
const { pcKey } = require('./faces');

const deck = createDeck(path.join(__dirname, '..'), 'com.fejapa.pc-monitor.');
const SENSOR_MS = 3e3;

// Up to one decimal, with the comma used in Portuguese.
const gb = (n) => (n >= 100 ? n.toFixed(0) : n.toFixed(1)).replace('.', ',');

function face({ settings: { view = 'gpu', graph } }) {
  const { cpu, ram, gpu, history } = sample;
  const h = graph ? history[view] : null;
  if (view === 'cpu') {
    if (cpu === null) return pcKey('CPU', '...', '', 0, [70, 90], h);
    return pcKey('CPU', `${Math.round(cpu)}%`, `pico ${Math.round(Math.max(...history.cpu))}%`, cpu, [70, 90], h);
  }
  if (view === 'ram') {
    if (!ram) return pcKey('RAM', '...', '', 0, [75, 90], h);
    const pct = (100 * ram.used) / ram.total;
    return pcKey('RAM', `${Math.round(pct)}%`, `${gb(ram.used / 2 ** 30)} de ${Math.round(ram.total / 2 ** 30)} GB`, pct, [75, 90], h);
  }
  if (!gpu) return pcKey(view === 'vram' ? 'VRAM' : 'GPU', '--', 'sem dados', 0, [70, 80], null);
  if (view === 'vram') {
    const pct = (100 * gpu.used) / gpu.total;
    return pcKey('VRAM', `${Math.round(pct)}%`, `${gb(gpu.used / 1024)} de ${Math.round(gpu.total / 1024)} GB`, pct, [75, 92], h);
  }
  return pcKey('GPU', `${Math.round(gpu.temp)}°`, `${Math.round(gpu.use)}%${gpu.watts === null ? ' de uso' : ` ${Math.round(gpu.watts)}W`}`, gpu.temp, [70, 80], h);
}

let sensing = false;
async function tick() {
  if (sensing || !deck.keys.size) return;
  sensing = true;
  try {
    await read();
    deck.drawAll();
  } finally {
    sensing = false;
  }
}

deck.run({ face, appear: tick, press: (context) => deck.flip(context, 'graph') });
setInterval(tick, SENSOR_MS);
