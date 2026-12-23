'use strict';
const { spawn } = require('node:child_process');

// Presses F13-F24 through one PowerShell helper that stays open, so a key
// takes effect at once. The helper ends when the plugin closes its input.
const KEY_HELPER = `
Add-Type 'using System;using System.Runtime.InteropServices;public class K{[DllImport("user32.dll")]public static extern void keybd_event(byte v,byte s,uint f,UIntPtr e);[DllImport("user32.dll")]public static extern uint MapVirtualKey(uint c,uint t);}'
while ($null -ne ($n = [Console]::In.ReadLine())) {
  $v = 0
  if (-not [int]::TryParse($n, [ref]$v) -or $v -lt 13 -or $v -gt 24) { continue }
  $k = [byte](0x6F + $v); $s = [byte][K]::MapVirtualKey($k, 0)
  [K]::keybd_event($k, $s, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [K]::keybd_event($k, $s, 2, [UIntPtr]::Zero)
}`;
let keyHelper = null;

function startKeys() {
  if (keyHelper) return;
  const child = spawn('powershell.exe', ['-NoProfile', '-EncodedCommand', Buffer.from(KEY_HELPER, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
  const gone = () => {
    if (keyHelper === child) keyHelper = null;
  };
  child.on('error', gone);
  child.on('exit', gone);
  child.stdin.on('error', gone);
  keyHelper = child;
}

// n: 13 to 24.
function pressFKey(n) {
  startKeys();
  keyHelper.stdin.write(`${n}\n`);
}

module.exports = { startKeys, pressFKey };
