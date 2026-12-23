# Copies the plugins to the Stream Deck plugins folder. The settings of the keys
# and the data and logs folders are kept; the program files are replaced.
#   .\tools\install.ps1                          every plugin
#   .\tools\install.ps1 -Plugin claude-deck      only this one (or a,b)
# Quit the Stream Deck app first and open it again afterwards.
param([string[]]$Plugin)
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot '..\plugins'
$all = (Get-ChildItem $source -Directory).Name -replace '^com\.fejapa\.|\.sdPlugin$'
$Plugin = @($Plugin -split ',' | Where-Object { $_ })
if (-not $Plugin) { $Plugin = $all }
foreach ($name in $Plugin) { if ($name -notin $all) { throw "Nao existe o plugin '$name'. Use: $($all -join ', ')" } }
if (Get-Process StreamDeck -ErrorAction SilentlyContinue) { throw 'Feche o Stream Deck (icone perto do relogio > Quit Stream Deck) e rode de novo.' }
$to = Join-Path $env:APPDATA 'Elgato\StreamDeck\Plugins'
if (-not (Test-Path $to)) { throw "Pasta de plugins nao encontrada: $to. Abra o Stream Deck uma vez antes." }
foreach ($name in $Plugin) {
  $from = Join-Path $source "com.fejapa.$name.sdPlugin"
  $dest = Join-Path $to "com.fejapa.$name.sdPlugin"
  [void](New-Item -ItemType Directory -Force $dest)
  Get-ChildItem $from | Where-Object { $_.Name -notin 'data', 'logs' } | Copy-Item -Destination $dest -Recurse -Force
  "instalado: $name"
}
'Pronto. Abra o Stream Deck.'
