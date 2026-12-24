# Stays open for the plugin and answers one line at a time, so a key takes
# effect at once; it ends when the plugin closes its input.
# Says "ready" once it can answer.
#   nvidia        answers {installed, shortcut, dir, seconds}: whether the app
#                 is there and has a shortcut to save, where clips go and how
#                 long they are
#   clip, replay  presses the shortcut that saves the last minutes, or turns
#                 Instant Replay on and off, as set in the NVIDIA app; answers
#                 {ok}, false without a shortcut
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$in = [IO.StreamReader]::new([Console]::OpenStandardInput(), [Text.UTF8Encoding]::new($false))
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class H {
  [DllImport("user32.dll")] static extern void keybd_event(byte v, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint c, uint t);
  public static void Press(byte[] keys) {
    foreach (byte k in keys) keybd_event(k, (byte)MapVirtualKey(k, 0), 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(40);
    Array.Reverse(keys);
    foreach (byte k in keys) keybd_event(k, (byte)MapVirtualKey(k, 0), 2, UIntPtr.Zero);
  }
}
'@
$shadow = 'HKCU:\Software\NVIDIA Corporation\Global\ShadowPlay\NVSPCAPS'
# Its settings stay behind when the app is removed, so they do not tell.
$places = @(
  'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*_ShadowPlay'
  "$env:ProgramFiles\NVIDIA Corporation\NVIDIA App\CEF\NVIDIA App.exe"
  "$env:ProgramFiles\NVIDIA Corporation\NVIDIA GeForce Experience\NVIDIA GeForce Experience.exe"
)
function Write-Answer($o) { [Console]::Out.WriteLine((ConvertTo-Json $o -Compress)); [Console]::Out.Flush() }
# The settings are kept as four bytes each, the lowest first.
function Get-Number($p, $name) { if ($p.$name) { [BitConverter]::ToInt32($p.$name, 0) } else { 0 } }
function Get-Shortcut($p, $name) {
  $n = Get-Number $p "${name}Count"
  if ($n -lt 1 -or $n -gt 4) { return }
  $keys = @(0..($n - 1) | ForEach-Object { Get-Number $p "$name$_" })
  if (-not @($keys | Where-Object { $_ -lt 1 -or $_ -gt 254 }).Count) { $keys }
}
function Send-Shortcut($name) {
  $keys = @(Get-Shortcut (Get-ItemProperty $shadow -ErrorAction SilentlyContinue) $name)
  if ($keys.Count) { [H]::Press([byte[]]$keys) }
  Write-Answer @{ ok = $keys.Count -gt 0 }
}
Write-Answer 'ready'
while ($null -ne ($line = $in.ReadLine())) {
  try {
    if ($line -eq 'clip') { Send-Shortcut 'DVRHKey' }
    elseif ($line -eq 'replay') { Send-Shortcut 'IRToggleHKey' }
    else {
      $p = Get-ItemProperty $shadow -ErrorAction SilentlyContinue
      $dir = if ($p.DefaultPathW) { [Text.Encoding]::Unicode.GetString($p.DefaultPathW).TrimEnd([char]0) } else { '' }
      Write-Answer @{ installed = (Test-Path $places) -contains $true; shortcut = @(Get-Shortcut $p 'DVRHKey').Count -gt 0; dir = $dir; seconds = Get-Number $p 'DVRBufferLen' }
    }
  } catch { Write-Answer $null }
}
