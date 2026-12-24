'use strict';
// Running programs and asking Windows about processes.
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');

// Resolves to stdout, or null on any failure; with anyExit, a program that ran
// and reported an error still gives what it wrote. env: variables to add, or to
// leave out when undefined.
function run(file, args, timeout = 5000, { anyExit = false, env = {} } = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer: 32e6, env: { ...process.env, ...env } }, (err, out) => resolve(err && !(anyExit && typeof err.code === 'number') ? null : String(out)));
  });
}

// For a program that needs administrator rights: Windows asks the person first.
// The values go in the environment, so nothing in them is read as a command.
const ELEVATE = `$a = @(ConvertFrom-Json $env:SD_ARGS | ForEach-Object { $_ })
$p = @{ FilePath = $env:SD_FILE; WorkingDirectory = (Split-Path $env:SD_FILE); Verb = 'RunAs'; ErrorAction = 'Stop' }
if ($a.Count) { $p.ArgumentList = $a }
Start-Process @p`;
// As a program reads it back: quotes inside are escaped, and so are the
// backslashes before a quote.
const quoted = (arg) => `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
function launchElevated(file, args) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ELEVATE], { windowsHide: true, timeout: 120e3, env: { ...process.env, SD_FILE: file, SD_ARGS: JSON.stringify(args.map(quoted)) } }, (err) => (err ? reject(new Error(`${file} was not started as administrator`)) : resolve(true)));
  });
}

// Programs start directly; shell: targets go through Explorer. Links do not:
// Explorer opens the Documents folder for one with ? or = in it. Rejects with
// the reason when the program does not start.
function launch(target, args = []) {
  const [file, argv] = /^shell:/i.test(target) ? ['explorer.exe', [target]]
    : /^[a-z][a-z0-9+.-]+:\/\//i.test(target) ? ['rundll32.exe', ['url.dll,FileProtocolHandler', target]]
      : [target, args];
  const child = spawn(file, argv, { detached: true, stdio: 'ignore', ...(file === target ? { cwd: path.dirname(target) } : {}) });
  return new Promise((resolve, reject) => {
    child.once('error', (e) => (e.code === 'EACCES' && file === target ? resolve(launchElevated(file, argv)) : reject(e)));
    child.once('spawn', () => {
      child.unref();
      resolve(true);
    });
  });
}

// What a person types or pastes as a path: quotes from "Copy as path" go, and
// %NAME% becomes that environment variable.
function cleanPath(str) {
  return String(str || '').trim().replace(/^"(.*)"$/, '$1').replace(/%([^%]+)%/g, (all, name) => process.env[name] || all);
}

const processes = (exe) => run('tasklist', ['/FI', `IMAGENAME eq ${exe}`, '/NH', '/FO', 'CSV']);
const idsIn = (out) => [...String(out || '').matchAll(/^"[^"]*","(\d+)"/gm)].map((m) => Number(m[1]));

// Process ids of a program.
const pids = async (exe) => idsIn(await processes(exe));

// null when Windows did not say.
async function isRunning(exe) {
  const out = await processes(exe);
  return out === null ? null : idsIn(out).length > 0;
}

// Resolves to what a PowerShell script prints, or null on any failure.
const ask = (script) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding = [Text.Encoding]::UTF8; ${script}`], 10e3);

// What opens an app of the Start menu, by its exact name there.
async function startMenuApp(name) {
  const id = String((await ask(`(Get-StartApps | Where-Object Name -eq '${name}' | Select-Object -First 1).AppID`)) || '').replace(/^\uFEFF/, '').trim();
  if (!id) throw new Error(`${name} is not in the Start menu`);
  return `shell:AppsFolder\\${id}`;
}

// Ids of the processes that started the running copies of a program.
async function parents(exe) {
  const out = await ask(`(Get-CimInstance Win32_Process -Filter "Name='${exe}'").ParentProcessId`);
  return (String(out || '').match(/\d+/g) || []).map(Number);
}

// When a process began, as a Windows file time; 0 when that cannot be read.
async function startOf(pid) {
  const out = await ask(`(Get-CimInstance Win32_Process -Filter 'ProcessId=${Number(pid)}').CreationDate.ToFileTimeUtc()`);
  return Number(String(out || '').trim()) || 0;
}

const READY_MS = 30e3; // at sign in it takes long to start
const ANSWER_MS = 8000;
const IDLE_MS = 60e3; // unused for this long, it is ended

// A PowerShell script that stays open and answers each line it gets with one
// line of JSON, so a key takes effect at once. It says "ready" first, and ends
// when its input closes. Returns tell(line), which resolves to the answer, or
// null. One that does not answer is ended, so a late answer is never taken for
// the next one.
function createHelper(script) {
  let helper = null; // { child, ready, asked: what waits for an answer, in order, gone, idle }
  function start() {
    if (helper) return helper;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const mine = { child, ready: false, asked: [] };
    mine.gone = () => {
      if (helper === mine) helper = null;
      clearTimeout(mine.idle);
      for (const done of mine.asked.splice(0)) done(null);
    };
    child.on('error', mine.gone);
    child.on('exit', mine.gone);
    child.stdin.on('error', mine.gone);
    let text = '';
    child.stdout.setEncoding('utf8').on('data', (part) => {
      const lines = (text + part).split('\n');
      text = lines.pop();
      for (const line of lines) {
        let got = null;
        try {
          got = JSON.parse(line);
        } catch {
          // counts as no answer
        }
        if (!mine.ready) {
          mine.ready = true;
          for (const wait of mine.asked) wait.started();
          continue;
        }
        const done = mine.asked.shift();
        if (done) done(got);
      }
    });
    helper = mine;
    return mine;
  }
  return (line) => new Promise((resolve) => {
    const mine = start();
    clearTimeout(mine.idle);
    const giveUp = () => {
      mine.gone(); // at once: a stuck one may not even end
      mine.child.kill();
    };
    let timer = setTimeout(giveUp, mine.ready ? ANSWER_MS : READY_MS);
    const done = (got) => {
      clearTimeout(timer);
      if (!mine.asked.length && helper === mine) {
        clearTimeout(mine.idle);
        mine.idle = setTimeout(() => {
          mine.gone();
          mine.child.stdin.end();
        }, IDLE_MS);
      }
      resolve(got);
    };
    done.started = () => {
      clearTimeout(timer);
      timer = setTimeout(giveUp, ANSWER_MS);
    };
    mine.asked.push(done);
    mine.child.stdin.write(`${line.replace(/[\r\n]/g, ' ')}\n`);
  });
}

module.exports = { quoted, createHelper, run, ask, startMenuApp, launch, cleanPath, pids, isRunning, parents, startOf };
