'use strict';
// Running programs and asking Windows about processes.
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');

// Resolves to stdout, or null on any failure.
function run(file, args, timeout = 5000) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout }, (err, out) => resolve(err ? null : String(out)));
  });
}

// For a program that needs administrator rights: Windows asks the person first.
// The values go in the environment, so nothing in them is read as a command.
const ELEVATE = `$a = @(ConvertFrom-Json $env:SD_ARGS | ForEach-Object { $_ } | ForEach-Object { '"' + $_ + '"' })
$p = @{ FilePath = $env:SD_FILE; WorkingDirectory = (Split-Path $env:SD_FILE); Verb = 'RunAs'; ErrorAction = 'Stop' }
if ($a.Count) { $p.ArgumentList = $a }
Start-Process @p`;
function launchElevated(file, args) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ELEVATE], { windowsHide: true, timeout: 120e3, env: { ...process.env, SD_FILE: file, SD_ARGS: JSON.stringify(args) } }, (err) => (err ? reject(new Error(`${file} was not started as administrator`)) : resolve(true)));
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

// Process ids of a program.
async function pids(exe) {
  const out = await run('tasklist', ['/FI', `IMAGENAME eq ${exe}`, '/NH', '/FO', 'CSV']);
  return [...String(out || '').matchAll(/^"[^"]*","(\d+)"/gm)].map((m) => Number(m[1]));
}

const isRunning = async (exe) => (await pids(exe)).length > 0;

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

module.exports = { run, ask, startMenuApp, launch, cleanPath, pids, isRunning, parents, startOf };
