# NOVA STAY 36 - Lobi kurulum betigi
# Bir ust klasorde client/src/App.jsx bulunan projede calisir.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$src = Join-Path $PSScriptRoot 'client\src'
$dst = Join-Path $project 'client\src'
$app = Join-Path $dst 'App.jsx'

if (-not (Test-Path $app)) {
  Write-Host 'HATA: ZIP icindeki NOVA_STAY_36 klasorunu projenin ana klasorune cikar.' -ForegroundColor Red
  exit 1
}

$original = [System.IO.File]::ReadAllText($app)
$pattern = '(?s)<div\s+className="virtual-lobby"\s*>.*?</div>\s*(?=</details>)'
$matches = [regex]::Matches($original, $pattern)
$alreadyInstalled = $original.Contains('<VirtualLobby />')

if (-not $alreadyInstalled -and $matches.Count -ne 1) {
  Write-Host 'HATA: Beklenen eski virtual-lobby blogu bulunamadi veya birden fazla eslesti.' -ForegroundColor Red
  Write-Host 'App.jsx degistirilmedi. README_KURULUM.txt dosyasindaki elle kurulum yolunu kullan.'
  exit 1
}

$updated = $original
if (-not $alreadyInstalled) {
  $updated = [regex]::Replace($updated, $pattern, '<VirtualLobby />')
}

if ($updated -notmatch 'import\s+VirtualLobby\s+from\s+["'']\./VirtualLobby["'']') {
  $importRegex = 'import\s+["'']\./App\.css["''];?'
  if (-not [regex]::IsMatch($updated, $importRegex)) {
    Write-Host 'HATA: App.css importu bulunamadi; App.jsx degistirilmedi.' -ForegroundColor Red
    exit 1
  }
  $replacement = 'import "./App.css";' + "`n" + 'import VirtualLobby from "./VirtualLobby";'
  $updated = [regex]::Replace($updated, $importRegex, $replacement)
}

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$backup = Join-Path $env:TEMP "nova_App_before36_$stamp.jsx"
Copy-Item $app $backup -Force
Copy-Item (Join-Path $src 'VirtualLobby.jsx') (Join-Path $dst 'VirtualLobby.jsx') -Force
Copy-Item (Join-Path $src 'VirtualLobby.css') (Join-Path $dst 'VirtualLobby.css') -Force
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($app, $updated, $utf8NoBom)

Write-Host 'BASARILI: Lobi dosyalari eklendi, App.jsx baglandi.' -ForegroundColor Green
Write-Host "Yedek App.jsx: $backup"
Write-Host 'Siradaki adim: cd client; npm.cmd run build'
