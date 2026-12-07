# NOVA STAY - one-click day/evening entrance setup (keeps all booking logic)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$source = Join-Path $PSScriptRoot 'client\src'
$dest = Join-Path $project 'client\src'
$sourceAssets = Join-Path $PSScriptRoot 'client\public\entrance'
$destAssets = Join-Path $project 'client\public\entrance'
$app = Join-Path $dest 'App.jsx'
if (-not (Test-Path $app)) { throw 'App.jsx bulunamadi. NOVA_STAY_GUN_AKSAM_GIRIS klasorunu proje ana klasorune koy.' }
$original = [System.IO.File]::ReadAllText($app)
$pattern = '(?s)<section\s+className="virtual-hotel"\s+id="virtual-hotel"\s*>.*?</section>'
$matchingCount = [regex]::Matches($original, $pattern).Count
if ($original.Contains('<HotelEntrance />')) {
  $updated = $original
  Write-Host 'HotelEntrance zaten baglanmis; tasarim dosyalari guncellenecek.' -ForegroundColor Yellow
} elseif ($matchingCount -eq 1) {
  $updated = [regex]::Replace($original, $pattern, '<HotelEntrance />')
} else {
  throw 'Eski sanal otel bolumu bulunamadi (veya birden fazla var). App.jsx degistirilmedi. README notunu oku.'
}
if ($updated -notmatch 'import\s+HotelEntrance\s+from\s+["'']\./HotelEntrance["'']') {
  $importPattern='import\s+["'']\./App\.css["''];?'
  if (-not [regex]::IsMatch($updated,$importPattern)) { throw 'App.css importu bulunamadi; App.jsx degistirilmedi.' }
  $updated=[regex]::Replace($updated,$importPattern,('import "./App.css";' + "`n" + 'import HotelEntrance from "./HotelEntrance";'),1)
}
if ($updated -notmatch '<VirtualLobby\s*/>') {
  $updated=[regex]::Replace($updated,'(?m)^import\s+VirtualLobby\s+from\s+["'']\./VirtualLobby["''];?\r?\n','')
}
$stamp=Get-Date -Format 'yyyyMMdd_HHmmss'
$backup=Join-Path $env:TEMP "nova_App_before_day_evening_$stamp.jsx"
Copy-Item $app $backup -Force
New-Item -ItemType Directory -Path $destAssets -Force | Out-Null
Copy-Item (Join-Path $source 'HotelEntrance.jsx') (Join-Path $dest 'HotelEntrance.jsx') -Force
Copy-Item (Join-Path $source 'HotelEntrance.css') (Join-Path $dest 'HotelEntrance.css') -Force
Copy-Item (Join-Path $sourceAssets '*') $destAssets -Force
[System.IO.File]::WriteAllText($app,$updated,(New-Object System.Text.UTF8Encoding($false)))
Write-Host 'BASARILI: NOVA STAY zarif gunduz/aksam kapisi kuruldu.' -ForegroundColor Green
Write-Host "App.jsx yedegi: $backup"
Write-Host 'Siradaki adim: cd client; npm.cmd run build'
