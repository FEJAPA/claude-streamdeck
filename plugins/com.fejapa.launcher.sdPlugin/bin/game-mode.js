'use strict';
// Game mode: pauses Wallpaper Engine while it runs and can open Discord.
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const { ask, launch, cleanPath, isRunning } = require('./lib/system');

const DISCORD = '%LOCALAPPDATA%\\Discord\\Update.exe';

// The running Wallpaper Engine as { pid, file }, or null. Asking Windows for
// the file saves the person from having to say where it is installed; it is
// empty when Windows does not tell, as for a program run as administrator.
async function wallpaper() {
  const out = await ask("Get-Process wallpaper64, wallpaper32 -ErrorAction SilentlyContinue | Select-Object -First 1 | ForEach-Object { \"$($_.Id)|$($_.Path)\" }; exit 0");
  const [, pid, file] = /(\d+)\|(.*)/.exec(String(out || '').replace(/\r/g, '')) || [];
  return pid ? { pid: Number(pid), file } : null;
}

// Whether a program could be started at all; its exit code does not count.
const started = (file, args) => new Promise((resolve) => {
  execFile(file, args, { windowsHide: true, timeout: 5000 }, (err) => resolve(!err || typeof err.code !== 'string'));
});

// Throws with the reason when the change could not be made.
async function set(on, withDiscord = true) {
  const w = await wallpaper();
  if (w && !w.file) throw new Error('Windows does not tell where Wallpaper Engine is; is it running as administrator?');
  if (w && !(await started(w.file, ['-control', on ? 'pause' : 'play']))) throw new Error(`${w.file} did not start`);
  const discord = cleanPath(DISCORD);
  if (on && withDiscord && fs.existsSync(discord) && !(await isRunning('Discord.exe'))) {
    try {
      await launch(discord, ['--processStart', 'Discord.exe']);
    } catch (e) {
      if (w) await started(w.file, ['-control', 'play']); // nothing half done
      throw e;
    }
  }
  return true;
}

module.exports = { wallpaper, set };
