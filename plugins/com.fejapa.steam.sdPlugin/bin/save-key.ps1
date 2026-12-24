# Guarda a chave da Steam Web API para as teclas da Steam no Stream Deck.
# A tecla abre esta janela quando falta a chave. Para apagar a chave guardada,
# apague o arquivo data\steam.key deste plugin.
# A chave nao aparece na tela. O Windows a criptografa para o seu usuario, e ela
# so e enviada para a propria Steam.
function Close-Window($code) {
  $null = Read-Host 'Aperte Enter para fechar'
  exit $code
}
$ErrorActionPreference = 'Stop'
$file = Join-Path (Split-Path $PSScriptRoot) 'data\steam.key'
Write-Host 'Crie a sua chave gratuita em https://steamcommunity.com/dev/apikey'
$secret = Read-Host 'Cole a chave da Steam com o botao direito do mouse e aperte Enter (na tela so aparecem asteriscos)' -AsSecureString
$plain = (New-Object System.Net.NetworkCredential('', $secret)).Password.Trim()
if ($plain -notmatch '^[0-9A-Fa-f]{32}$') {
  Write-Host 'Isso nao parece uma chave da Steam: ela tem 32 letras e numeros. Nada foi guardado.' -ForegroundColor Yellow
  Close-Window 1
}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try {
  $null = Invoke-RestMethod 'https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?steamids=76561197960435530' -Headers @{ 'x-webapi-key' = $plain } -MaximumRedirection 0 -TimeoutSec 15
} catch {
  $code = 0
  if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
  if ($code -eq 401 -or $code -eq 403) {
    Write-Host 'A Steam recusou essa chave. Nada foi guardado.' -ForegroundColor Yellow
    Close-Window 1
  }
  Write-Host 'Nao consegui falar com a Steam para conferir. Vou guardar mesmo assim.' -ForegroundColor Yellow
}
try {
  $null = New-Item -ItemType Directory -Force (Split-Path $file)
  ConvertTo-SecureString $plain -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $file -Encoding ascii
} catch {
  Write-Host "Nao consegui guardar a chave: $($_.Exception.Message)" -ForegroundColor Yellow
  Close-Window 1
}
Write-Host 'Chave guardada. As teclas da Steam usam essa chave em alguns segundos.' -ForegroundColor Green
Close-Window 0
