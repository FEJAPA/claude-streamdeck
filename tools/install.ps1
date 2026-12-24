# Copies the plugins you choose to the Stream Deck plugins folder. The settings
# of the keys and the data and logs folders are kept; the program files are
# replaced.
#   .\tools\install.ps1                          shows the list and asks
#   .\tools\install.ps1 -Plugin steam,repos      only these
#   .\tools\install.ps1 -Plugin tudo             every one
#   .\tools\install.ps1 -List                    only shows the list
# Quit the Stream Deck app first and open it again afterwards.
param([string[]]$Plugin, [switch]$List)
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot '..\plugins'
$to = Join-Path $env:APPDATA 'Elgato\StreamDeck\Plugins'
$all = @((Get-ChildItem $source -Directory).Name -replace '^com\.fejapa\.|\.sdPlugin$')

function Show-Plugins {
  for ($i = 0; $i -lt $all.Count; $i++) {
    $about = Get-Content -Raw -Encoding UTF8 (Join-Path $source "com.fejapa.$($all[$i]).sdPlugin\manifest.json") | ConvertFrom-Json
    $here = if (Test-Path (Join-Path $to "com.fejapa.$($all[$i]).sdPlugin\manifest.json")) { ' [ja instalado]' } else { '' }
    '{0,3}. {1,-14} {2}{3}' -f ($i + 1), $all[$i], $about.Description, $here
  }
}

if ($List) { [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); Show-Plugins; return }
if (-not $Plugin) {
  Show-Plugins | Out-Host
  $Plugin = @(Read-Host 'Quais instalar? Numeros ou nomes separados por virgula, ou tudo')
}
$Plugin = @($Plugin -split '[,\s]+' | Where-Object { $_ } | ForEach-Object { if ($_ -match '^\d{1,3}$' -and [int]$_ -ge 1 -and [int]$_ -le $all.Count) { $all[[int]$_ - 1] } else { $_ } } | Select-Object -Unique)
if (-not $Plugin) { 'Nada foi instalado.'; return }
if ($Plugin -contains 'tudo') { $Plugin = $all }
foreach ($name in $Plugin) { if ($name -notin $all) { throw "Nao existe o plugin '$name'. Use: $($all -join ', ')" } }
if (Get-Process StreamDeck -ErrorAction SilentlyContinue) { throw 'Feche o Stream Deck (icone perto do relogio > Quit Stream Deck) e rode de novo.' }
if (-not (Test-Path $to)) { throw "Pasta de plugins nao encontrada: $to. Abra o Stream Deck uma vez antes." }
foreach ($name in $Plugin) {
  $from = Join-Path $source "com.fejapa.$name.sdPlugin"
  $dest = Join-Path $to "com.fejapa.$name.sdPlugin"
  [void](New-Item -ItemType Directory -Force $dest)
  Get-ChildItem $from | Where-Object { $_.Name -notin 'data', 'logs' } | Copy-Item -Destination $dest -Recurse -Force
  "instalado: $name"
}
'Pronto. Abra o Stream Deck.'
