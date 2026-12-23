# Picks a Fan Xpert mode in Armoury Crate by clicking its button.
# The page is drawn in a web view without accessible controls, so the button
# is found by its position in the maximised window. It never clicks unless
# Armoury Crate is the window under the cursor, and it succeeds only when the
# ASUS fan service has saved new curves. Prints OK or FAIL <reason>.
param([Parameter(Mandatory)][ValidateSet('silent', 'standard', 'turbo', 'full')][string]$Mode)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class W {
  [StructLayout(LayoutKind.Sequential)] public struct P { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(P p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out P p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
}
'@
[void][W]::SetProcessDPIAware()
# Button centres as fractions of the maximised window.
$spots = @{ silent = @(763, 117); standard = @(814, 117); turbo = @(866, 117); full = @(917, 117) }
# Another layout goes in data\spots.json, which updates keep: {"silent":[763,117],...}
$own = Join-Path $PSScriptRoot '..\data\spots.json'
if (Test-Path $own) {
  try { $read = Get-Content $own -Raw | ConvertFrom-Json } catch { 'FAIL spots.json is not valid'; return }
  foreach ($name in @($spots.Keys)) { if ($read.$name) { $spots[$name] = @($read.$name) } }
}
$store = Get-ChildItem "${env:ProgramFiles(x86)}\ASUS\AsusFanControlService\*\FanStore.xml" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
if (-not $store) { 'FAIL no FanStore.xml'; return }

$A = [Windows.Automation.AutomationElement]
$scope = [Windows.Automation.TreeScope]
function Find-Window {
  $A::RootElement.FindFirst($scope::Children, (New-Object Windows.Automation.PropertyCondition($A::NameProperty, 'Armoury Crate')))
}
function Select-FanPage($w) {
  $c = New-Object Windows.Automation.AndCondition(
    (New-Object Windows.Automation.PropertyCondition($A::NameProperty, 'Fan Xpert')),
    (New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty, [Windows.Automation.ControlType]::ListItem)))
  $item = $w.FindFirst($scope::Descendants, $c)
  if (-not $item) { return $false }
  $p = $item.GetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern)
  if (-not $p.Current.IsSelected) { $p.Select(); Start-Sleep -Seconds 3 }
  return $true
}

$before = [W]::GetForegroundWindow()
$cursor = New-Object W+P
[void][W]::GetCursorPos([ref]$cursor)
$result = 'FAIL no change'
$h = [IntPtr]::Zero
try {
  $wasOpen = [bool](Find-Window)
  $app = (Get-StartApps | Where-Object Name -eq 'Armoury Crate' | Select-Object -First 1).AppID
  if (-not $app) { $result = 'FAIL no Armoury Crate'; return }
  Start-Process "shell:AppsFolder\$app"
  $end = (Get-Date).AddSeconds(20)
  do { Start-Sleep -Milliseconds 400; $w = Find-Window } while (-not $w -and (Get-Date) -lt $end)
  if (-not $w) { $result = 'FAIL no window'; return }
  $h = [IntPtr]$w.Current.NativeWindowHandle
  if (-not $wasOpen) { Start-Sleep -Seconds 5 }
  [void][W]::ShowWindow($h, 3)
  [void][W]::SetForegroundWindow($h)
  Start-Sleep -Milliseconds 700
  $end = (Get-Date).AddSeconds(12)
  while (-not (Select-FanPage $w)) { if ((Get-Date) -gt $end) { $result = 'FAIL no Fan Xpert page'; return }; Start-Sleep -Milliseconds 500 }

  $r = $w.Current.BoundingRectangle
  $pt = New-Object W+P
  $pt.X = [int]($r.X + $spots[$Mode][0] * $r.Width / 1456)
  $pt.Y = [int]($r.Y + $spots[$Mode][1] * $r.Height / 819)
  $stamp = (Get-Item $store.FullName).LastWriteTimeUtc
  for ($i = 0; $i -lt 3 -and $result -ne 'OK'; $i++) {
    if ([W]::GetForegroundWindow() -ne $h -or [W]::GetAncestor([W]::WindowFromPoint($pt), 2) -ne $h) { $result = 'FAIL window not in front'; break }
    [void][W]::SetCursorPos($pt.X, $pt.Y)
    Start-Sleep -Milliseconds 120
    [W]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 60
    [W]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
    $end = (Get-Date).AddSeconds(4)
    while ((Get-Date) -lt $end) {
      if ((Get-Item $store.FullName).LastWriteTimeUtc -ne $stamp) { Start-Sleep -Milliseconds 800; $result = 'OK'; break }
      Start-Sleep -Milliseconds 200
    }
  }
}
catch { $result = "FAIL $($_.Exception.Message)" }
finally {
  [void][W]::SetCursorPos($cursor.X, $cursor.Y)
  if ($h -ne [IntPtr]::Zero) {
    if ($before -ne $h) { [void][W]::ShowWindow($h, 6) }
    [void][W]::SetForegroundWindow($before)
  }
  $result
}
