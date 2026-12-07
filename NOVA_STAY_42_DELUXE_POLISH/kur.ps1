# NOVA STAY 42 - safe single-room visual and movement fix.
# Run from the project ROOT after unzipping: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\NOVA_STAY_42_DELUXE_POLISH\kur.ps1
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$src = Join-Path $project 'client\src'
$dstTextures = Join-Path $project 'client\public\room3d\textures'
$packageSrc = Join-Path $PSScriptRoot 'client\src'
$packageTex = Join-Path $PSScriptRoot 'client\public\room3d\textures'
$target = Join-Path $src 'RoomWalk3D.jsx'
$cssTarget = Join-Path $src 'RoomWalk3D.css'
$explorer = Join-Path $src 'HotelRoomExplorer.jsx'
if (!(Test-Path $target) -or !(Test-Path $cssTarget) -or !(Test-Path $explorer)) {
  throw 'RoomWalk3D / HotelRoomExplorer not found. Expected NOVA STAY 41. No changes were made.'
}
$original = [IO.File]::ReadAllText($target)
if ($original.Contains('NOVA STAY 42')) {
  Write-Host '42 is already installed. No second installation.' -ForegroundColor Yellow
  exit 0
}
if (!$original.Contains('NOVA STAY 41') -or !$original.Contains('function loadPremiumModels')) {
  throw 'Unexpected RoomWalk3D version. Install stopped to protect your changes.'
}
if (!([IO.File]::ReadAllText($explorer)).Contains('RoomWalk3D')) {
  throw 'Room explorer is not connected to RoomWalk3D. Install stopped.'
}
$names = @('RoomWalk3D.jsx','RoomWalk3D.css')
$texNames = @('oak-floor.jpg','oak-floor-height.jpg')
foreach ($n in $names) {
  if (!(Test-Path (Join-Path $packageSrc $n))) { throw "Missing file in ZIP: $n" }
}
foreach ($n in $texNames) {
  if (!(Test-Path (Join-Path $packageTex $n))) { throw "Missing texture in ZIP: $n" }
  if (!(Test-Path (Join-Path $dstTextures $n))) { throw "Existing texture missing: $n. Expected version 41." }
}
$backup = Join-Path $project ('NOVA_STAY_42_YEDEK_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory $backup -Force | Out-Null
try {
  foreach ($n in $names) { Copy-Item (Join-Path $src $n) (Join-Path $backup $n) -Force }
  foreach ($n in $texNames) { Copy-Item (Join-Path $dstTextures $n) (Join-Path $backup $n) -Force }
  foreach ($n in $names) { Copy-Item (Join-Path $packageSrc $n) (Join-Path $src $n) -Force }
  foreach ($n in $texNames) { Copy-Item (Join-Path $packageTex $n) (Join-Path $dstTextures $n) -Force }
  Set-Content -Path (Join-Path $PSScriptRoot 'SON_YEDEK_KONUMU.txt') -Value $backup -Encoding UTF8
} catch {
  foreach ($n in $names) {
    $b=Join-Path $backup $n
    if (Test-Path $b) { Copy-Item $b (Join-Path $src $n) -Force }
  }
  foreach ($n in $texNames) {
    $b=Join-Path $backup $n
    if (Test-Path $b) { Copy-Item $b (Join-Path $dstTextures $n) -Force }
  }
  throw "Install failed and original files restored: $($_.Exception.Message)"
}
Write-Host 'SUCCESS: NOVA STAY 42 Deluxe polishing installed.' -ForegroundColor Green
Write-Host 'Modified: only RoomWalk3D.jsx, RoomWalk3D.css, oak-floor.jpg, oak-floor-height.jpg.'
Write-Host "Backup: $backup"
Write-Host 'No server, database, booking routes or .env files were changed.'
Write-Host 'Next: cd client; npm.cmd run build; cd ..'
Write-Host 'Open Deluxe 3D walkthrough and test chair, bed toggle, collisions and room booking.'
Write-Host 'Do NOT commit until the visual test looks right.'
