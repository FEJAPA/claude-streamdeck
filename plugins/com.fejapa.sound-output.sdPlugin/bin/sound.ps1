# Stays open for the plugin and answers one line at a time, so a key takes
# effect at once; it ends when the plugin closes its input.
# Says "ready" once it can answer.
#   audio      answers {now, outputs}: the id of the sound output in use, and
#              those ready, each with id, name (of the device), kind (what
#              Windows calls the output) and calls (Bluetooth sound for calls)
#   out <id>   makes that output the default, then answers as audio does
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$in = [IO.StreamReader]::new([Console]::OpenStandardInput(), [Text.UTF8Encoding]::new($false))
Add-Type @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDevices { void GetCount(out uint n); void Item(uint i, out IDevice d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDevice { void Activate(); void OpenPropertyStore(); void GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); }
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IEnumerator { void EnumAudioEndpoints(int flow, uint states, out IDevices all); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice d); }
[ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPolicy { void M1(); void M2(); void M3(); void M4(); void M5(); void M6(); void M7(); void M8(); void M9(); void M10(); void SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role); }
public static class H {
  static object New(string id) { return Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid(id))); }
  static IEnumerator All() { return (IEnumerator)New("BCDE0395-E52F-467C-8E3D-C4579291692E"); }
  public static string Now() { IDevice d; string id = ""; if (All().GetDefaultAudioEndpoint(0, 1, out d) == 0) d.GetId(out id); return id; }
  public static string[] Ready() {
    IDevices all; uint n; All().EnumAudioEndpoints(0, 1, out all); all.GetCount(out n);
    var ids = new List<string>();
    for (uint i = 0; i < n; i++) { IDevice d; string id; all.Item(i, out d); d.GetId(out id); ids.Add(id); }
    return ids.ToArray();
  }
  // For programs, music and calls alike.
  public static void Use(string id) { var p = (IPolicy)New("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9"); for (int role = 0; role < 3; role++) p.SetDefaultEndpoint(id, role); }
}
'@
$render = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\MMDevices\Audio\Render'
function Write-Answer($o) { [Console]::Out.WriteLine((ConvertTo-Json $o -Compress)); [Console]::Out.Flush() }
function Get-Output($id) {
  $p = Get-ItemProperty "$render\$($id.Split('.')[-1])\Properties" -ErrorAction SilentlyContinue
  @{
    id = $id
    name = [string]$p.'{b3f8fa53-0004-438e-9003-51a46e139bfc},6'
    kind = [string]$p.'{a45c254e-df1c-4efd-8020-67d146a850e0},2'
    calls = $p.'{a45c254e-df1c-4efd-8020-67d146a850e0},24' -eq 'BTHHFENUM'
  }
}
function Write-Audio { Write-Answer @{ now = [H]::Now(); outputs = @([H]::Ready() | ForEach-Object { Get-Output $_ }) } }
Write-Answer 'ready'
while ($null -ne ($line = $in.ReadLine())) {
  try {
    if ($line -like 'out *') {
      $id = $line.Substring(4)
      if ([H]::Ready() -contains $id) { [H]::Use($id) }
    }
    Write-Audio
  } catch { Write-Answer $null }
}
