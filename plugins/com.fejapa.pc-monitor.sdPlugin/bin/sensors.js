'use strict';
// CPU, memory and NVIDIA GPU readings. The GPU ones come from nvidia-smi,
// which is installed with the driver, and the processor's temperature from MSI
// Afterburner while it is open; without them they are null.
const os = require('node:os');
const { spawn } = require('node:child_process');
const { isRunning, run } = require('./lib/system');

const HISTORY = 36; // samples kept for the graph
const GPU_FIELDS = 'temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw';

// gpu: undefined before the first reading, null without one.
const sample = { at: 0 };
const OLD_MS = 15e3; // read before the keys were hidden or the PC slept
function forgetOld() {
  if (Date.now() - sample.at > OLD_MS) Object.assign(sample, { at: 0, cpu: null, heat: null, ram: null, gpu: undefined, history: { cpu: [], ram: [], gpu: [], vram: [] } });
}
forgetOld();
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

// Windows gives no processor temperature to a program without administrator
// rights. MSI Afterburner, while open, shares its own readings in memory: a
// header, then entries with the name at 0, the unit at 260 and the value, a
// float, at 1300.
const HEAT_HELPER = `
$c = [Globalization.CultureInfo]::InvariantCulture
while ($null -ne [Console]::In.ReadLine()) {
  $r = @{}; $m = $null; $v = $null
  try {
    $m = [IO.MemoryMappedFiles.MemoryMappedFile]::OpenExisting('MAHMSharedMemory', [IO.MemoryMappedFiles.MemoryMappedFileRights]::Read)
    $v = $m.CreateViewAccessor(0, 0, [IO.MemoryMappedFiles.MemoryMappedFileAccess]::Read)
    if ($v.ReadUInt32(0) -eq 0x4D41484D) {
      $h = $v.ReadUInt32(8); $n = [Math]::Min(512, $v.ReadUInt32(12)); $z = $v.ReadUInt32(16)
      for ($i = 0; $i -lt $n; $i++) {
        $o = $h + $i * $z; $b = New-Object byte[] 40; [void]$v.ReadArray($o, $b, 0, 40)
        $s = [Text.Encoding]::ASCII.GetString($b).Split([char]0)[0]
        if ($s -eq 'CPU temperature' -or $s -eq 'CPU power') {
          $t = $v.ReadSingle($o + 1300); [void]$v.ReadArray($o + 260, $b, 0, 10)
          if ($s -eq 'CPU temperature' -and [Text.Encoding]::ASCII.GetString($b, 0, 10).Split([char]0)[0] -like '*F') { $t = ($t - 32) / 1.8 }
          $r[$s] = $t
        }
      }
    }
  } catch { } finally { if ($v) { $v.Dispose() }; if ($m) { $m.Dispose() } }
  [Console]::Out.WriteLine(([double]$r['CPU temperature']).ToString('0.0', $c) + ' ' + ([double]$r['CPU power']).ToString('0.0', $c))
}`;
const HEAT_LOOK_MS = 15e3; // how often to see whether Afterburner is open
const HEAT_OLD_MS = 10e3;
const heat = { child: null, lookedAt: 0, at: 0, value: null, wanted: false };

// '61.5 88.0' -> { temp, watts }; null when the temperature makes no sense.
function parseHeat(line) {
  const [temp, watts] = String(line).trim().split(' ').map(Number);
  return temp > 0 && temp < 130 ? { temp, watts: watts > 0 && watts < 2000 ? watts : 0 } : null;
}

function stopHeat() {
  if (heat.child) heat.child.stdin.end();
  Object.assign(heat, { child: null, value: null, lookedAt: 0, wanted: false });
}

function startHeat() {
  const child = spawn('powershell.exe', ['-NoProfile', '-EncodedCommand', Buffer.from(HEAT_HELPER, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const gone = () => {
    if (heat.child === child) heat.child = null;
  };
  child.on('error', gone);
  child.on('exit', gone);
  child.stdin.on('error', gone);
  let rest = '';
  child.stdout.on('data', (d) => {
    const lines = (rest + d).split('\n');
    rest = lines.pop();
    if (lines.length && heat.child === child) Object.assign(heat, { value: parseHeat(lines.pop()), at: Date.now() });
  });
  heat.child = child;
  child.stdin.write('\n'); // the first answer is ready by the next reading
}

// Starts or ends the helper as Afterburner opens and closes. The answer may
// come after stopHeat(): then it does not count.
async function lookForHeat() {
  const isOpen = await isRunning('MSIAfterburner.exe');
  if (!heat.wanted || isOpen === null) return;
  if (!isOpen && heat.child) {
    const at = heat.lookedAt;
    stopHeat();
    Object.assign(heat, { lookedAt: at, wanted: true });
  } else if (isOpen && !heat.child) startHeat();
}

// The last answer; asks for the next one. Never waits.
function readHeat() {
  const now = Date.now();
  heat.wanted = true;
  if (now - heat.lookedAt >= HEAT_LOOK_MS) {
    heat.lookedAt = now;
    lookForHeat();
  }
  if (heat.child && heat.child.stdin.writable) heat.child.stdin.write('\n');
  return heat.value && now - heat.at < HEAT_OLD_MS ? heat.value : null;
}

// withHeat: a key shows the processor's temperature.
async function read(withHeat) {
  forgetOld();
  sample.cpu = cpuPercent();
  sample.heat = withHeat ? readHeat() : null;
  sample.ram = { used: os.totalmem() - os.freemem(), total: os.totalmem() };
  push('cpu', sample.cpu === null ? NaN : sample.cpu);
  push('ram', (100 * sample.ram.used) / sample.ram.total);
  sample.gpu = parseGpu(await run('nvidia-smi', [`--query-gpu=${GPU_FIELDS}`, '--format=csv,noheader,nounits']));
  if (sample.gpu) {
    push('gpu', sample.gpu.temp);
    push('vram', (100 * sample.gpu.used) / sample.gpu.total);
  }
  sample.at = Date.now();
}

module.exports = { sample, forgetOld, read, stopHeat, parseGpu, parseHeat };
