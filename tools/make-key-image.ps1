# Makes a 144x144 key image from artwork or a program icon that is already on
# this PC, for the "Imagem" setting of the launcher keys.
#   .\tools\make-key-image.ps1 -Out jogo.png -Logo logo.png -Back fundo.jpg
#   .\tools\make-key-image.ps1 -Out programa.png -Logo 'C:\...\programa.exe' -Label Programa
param(
  [Parameter(Mandatory)][string]$Out,
  [string]$Logo, # png, jpg or exe, drawn whole
  [string]$Back, # png or jpg that fills the key, darkened behind the logo
  [string]$Color = '#1F1E1D',
  [string]$Label
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Ico {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern uint PrivateExtractIcons(string f, int i, int cx, int cy, IntPtr[] h, uint[] id, uint n, uint flags);
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr h);
}
'@

function Get-Art($path) {
  if ($path -match '\.(png|jpg)$') { return [Drawing.Image]::FromFile($path) }
  $h = New-Object IntPtr[] 1; $id = New-Object uint32[] 1
  if ([Ico]::PrivateExtractIcons($path, 0, 256, 256, $h, $id, 1, 0) -lt 1 -or $h[0] -eq [IntPtr]::Zero) { throw "no icon in $path" }
  $b = [Drawing.Icon]::FromHandle($h[0]).ToBitmap(); [void][Ico]::DestroyIcon($h[0]); return $b
}

$size = 144
$bmp = New-Object Drawing.Bitmap $size, $size
$g = [Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.SmoothingMode = 'HighQuality'
$g.Clear([Drawing.ColorTranslator]::FromHtml($Color))

# Draws art centred, scaled by the chosen fit.
function Add-Art($path, [scriptblock]$fit) {
  $art = Get-Art (Resolve-Path $path).Path
  $s = & $fit $art; $w = $art.Width * $s; $h = $art.Height * $s
  $g.DrawImage($art, [single](($size - $w) / 2), [single](($size - $h) / 2), [single]$w, [single]$h)
  $art.Dispose()
}
function Add-Shade($alpha, $top) {
  $brush = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb($alpha, 0, 0, 0))
  $g.FillRectangle($brush, 0, $top, $size, $size - $top)
}

if ($Back) {
  Add-Art $Back { param($a) [Math]::Max($size / $a.Width, $size / $a.Height) }
  if ($Logo) { Add-Shade 120 0 }
}
if ($Logo) { Add-Art $Logo { param($a) [Math]::Min(128 / $a.Width, 128 / $a.Height) } }
if ($Label) {
  Add-Shade 190 108
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $font = New-Object Drawing.Font 'Segoe UI', 20, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
  $middle = New-Object Drawing.StringFormat; $middle.Alignment = 'Center'; $middle.LineAlignment = 'Center'
  $g.DrawString($Label, $font, [Drawing.Brushes]::White, (New-Object Drawing.RectangleF -10, 108, 164, 36), $middle)
}
$g.Dispose()
$file = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Out)
$bmp.Save($file, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
"$file $((Get-Item $file).Length) bytes"
