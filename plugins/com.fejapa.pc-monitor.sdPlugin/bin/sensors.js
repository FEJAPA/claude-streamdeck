'use strict';
// CPU, memory and NVIDIA GPU readings. The GPU ones come from nvidia-smi,
// which is installed with the driver; without it they are null.
const os = require('node:os');
const { run } = require('./lib/system');

const HISTORY = 36; // samples kept for the graph
const GPU_FIELDS = 'temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw';

const sample = { cpu: null, ram: null, gpu: null, history: { cpu: [], ram: [], gpu: [], vram: [] } };
let lastCpu = null;
const CPU_MIN_MS = 500; // a shorter stretch says little
const CPU_MAX_MS = 10e3; // a longer one is an average of the time nobody looked

function cpuPercent() {
  let idle = 0;
  let total = 0;
  for (const c of os.cpus()) {
    for (const v of Object.values(c.times)) total += v;
    idle += c.times.idle;
  }
  const prev = lastCpu;
  const at = Date.now();
  if (prev && at - prev.at < CPU_MIN_MS) return sample.cpu;
  lastCpu = { idle, total, at };
  if (!prev || total <= prev.total || at - prev.at > CPU_MAX_MS) return null;
  return 100 * (1 - (idle - prev.idle) / (total - prev.total));
}

function parseGpu(out) {
  if (!out) return null;
  const v = out.trim().split('\n')[0].split(',').map(Number);
  if (v.length < 5 || !v.slice(0, 4).every(Number.isFinite)) return null;
  return { temp: v[0], use: v[1], used: v[2], total: v[3], watts: Number.isFinite(v[4]) ? v[4] : null };
}

function push(name, value) {
  if (!Number.isFinite(value)) return;
  const h = sample.history[name];
  h.push(value);
  if (h.length > HISTORY) h.shift();
}

async function read() {
  sample.cpu = cpuPercent();
  sample.ram = { used: os.totalmem() - os.freemem(), total: os.totalmem() };
  push('cpu', sample.cpu === null ? NaN : sample.cpu);
  push('ram', (100 * sample.ram.used) / sample.ram.total);
  sample.gpu = parseGpu(await run('nvidia-smi', [`--query-gpu=${GPU_FIELDS}`, '--format=csv,noheader,nounits']));
  if (sample.gpu) {
    push('gpu', sample.gpu.temp);
    push('vram', (100 * sample.gpu.used) / sample.gpu.total);
  }
  return sample;
}

module.exports = { sample, read, parseGpu };
