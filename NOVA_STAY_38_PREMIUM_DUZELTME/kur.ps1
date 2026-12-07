# NOVA STAY 38 - tek kurulum. 37 resepsiyonundan devam eder, kullanici verisini silmez.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$src = Join-Path $PSScriptRoot 'client\src'
$dest = Join-Path $project 'client\src'
$public = Join-Path $project 'client\public\entrance'
$app = Join-Path $dest 'App.jsx'
if (-not (Test-Path $app)) { throw 'client/src/App.jsx bulunamadi. Paket klasorunu proje ana klasorune tasiyin.' }
$txt = [IO.File]::ReadAllText($app)
if (-not $txt.Contains('onRoomsFound={') -or -not (Test-Path (Join-Path $dest 'HotelReception.jsx'))) {
  throw '37. resepsiyon kurulu degil gibi gorunuyor. Dosyalar degistirilmedi.'
}
$files = @('HotelEntrance.jsx','HotelEntrance.css','HotelRoomExplorer.jsx','HotelRoomExplorer.css')
foreach ($name in $files) { if (-not (Test-Path (Join-Path $src $name))) { throw "Paket eksik: $name" } }
$image = Join-Path $PSScriptRoot 'client\public\entrance\hero-entrance.webp'
if (-not (Test-Path $image)) { throw 'Yuksek kaliteli giris fotografi bulunamadi.' }
# Once yedek al; daha sonra yalnizca ilgili dosyalari guncelle.
$backup = Join-Path $project ("NOVA_STAY_38_YEDEK_" + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $backup -Force | Out-Null
foreach ($name in $files) {
  $old = Join-Path $dest $name
  if (Test-Path $old) { Copy-Item $old (Join-Path $backup $name) -Force }
}
if (Test-Path (Join-Path $public 'hero-entrance.webp')) {
  Copy-Item (Join-Path $public 'hero-entrance.webp') (Join-Path $backup 'hero-entrance.webp') -Force
}
New-Item -ItemType Directory -Path $public -Force | Out-Null
foreach ($name in $files) { Copy-Item (Join-Path $src $name) (Join-Path $dest $name) -Force }
Copy-Item $image (Join-Path $public 'hero-entrance.webp') -Force
Write-Host "KURULDU: Kaliteli giris + oda kesfi + simulasyon icinde rezervasyon." -ForegroundColor Green
Write-Host "Yedek: $backup"
Write-Host 'Frontend derlemesini kontrol edin: cd client; npm.cmd run build; cd ..'
Write-Host 'ZIP klasorlerini ve yedekleri GitHub a eklemeyin.'
