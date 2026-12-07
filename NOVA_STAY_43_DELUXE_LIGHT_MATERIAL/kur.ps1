# NOVA STAY 43 - lighting and material fidelity pass for an existing 42 installation.
# Run from project root: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\NOVA_STAY_43_DELUXE_LIGHT_MATERIAL\kur.ps1
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$srcDir = Join-Path $project 'client\src'
$texDir = Join-Path $project 'client\public\room3d\textures'
$pkgSrc = Join-Path $PSScriptRoot 'client\src'
$pkgTex = Join-Path $PSScriptRoot 'client\public\room3d\textures'
$target = Join-Path $srcDir 'RoomWalk3D.jsx'
$explorer = Join-Path $srcDir 'HotelRoomExplorer.jsx'
$cssTarget = Join-Path $srcDir 'RoomWalk3D.css'
if (!(Test-Path $target) -or !(Test-Path $cssTarget) -or !(Test-Path $explorer)) {
  throw 'Expected NOVA STAY 42 room files were not found. No changes made.'
}
$original=[IO.File]::ReadAllText($target)
if ($original.Contains('NOVA STAY 43')) {
  Write-Host '43 is already installed. No changes made.' -ForegroundColor Yellow
  exit 0
}
if (!$original.Contains('NOVA STAY 42') -or !$original.Contains('function loadPremiumModels')) {
  throw 'Unexpected RoomWalk3D version: expected 42. Install cancelled without changes.'
}
if (!$original.Contains('const AVATAR_RADIUS') -or !$original.Contains('const moveBy=')) {
  throw 'Movement engine differs from expected 42. Install cancelled.'
}
if (!([IO.File]::ReadAllText($explorer)).Contains('RoomWalk3D')) {
  throw 'Room explorer is not wired to RoomWalk3D. Install cancelled.'
}
$sourceNames=@('RoomWalk3D.jsx','RoomWalk3D.css')
$textureNames=@('limestone-floor-color.jpg','limestone-floor-normal.jpg','limestone-floor-height.jpg','limestone-floor-roughness.jpg','rug-weave-color.jpg','rug-weave-height.jpg')
foreach ($n in $sourceNames) { if (!(Test-Path (Join-Path $pkgSrc $n))) { throw "Package incomplete: $n" } }
foreach ($n in $textureNames) { if (!(Test-Path (Join-Path $pkgTex $n))) { throw "Package incomplete: $n" } }
if (!(Test-Path $texDir)) { throw 'Missing existing 3D texture directory. No changes made.' }
$backup = Join-Path $project ('NOVA_STAY_43_YEDEK_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory $backup -Force | Out-Null
New-Item -ItemType Directory (Join-Path $backup 'src') -Force | Out-Null
New-Item -ItemType Directory (Join-Path $backup 'textures') -Force | Out-Null
foreach ($n in $sourceNames) {Copy-Item (Join-Path $srcDir $n) (Join-Path $backup 'src') -Force}
foreach ($n in $textureNames) { $old=Join-Path $texDir $n; if(Test-Path $old){Copy-Item $old (Join-Path $backup 'textures') -Force} }
try {
  foreach ($n in $sourceNames) { Copy-Item (Join-Path $pkgSrc $n) (Join-Path $srcDir $n) -Force }
  foreach ($n in $textureNames) { Copy-Item (Join-Path $pkgTex $n) (Join-Path $texDir $n) -Force }
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'SON_YEDEK_KONUMU.txt'),$backup)
} catch {
  foreach ($n in $sourceNames) {Copy-Item (Join-Path (Join-Path $backup 'src') $n) (Join-Path $srcDir $n) -Force}
  foreach ($n in $textureNames) {
    $old=Join-Path (Join-Path $backup 'textures') $n
    if (Test-Path $old) {Copy-Item $old (Join-Path $texDir $n) -Force}
    else {Remove-Item (Join-Path $texDir $n) -Force -ErrorAction SilentlyContinue}
  }
  throw "Install failed: rolled back changed files. $($_.Exception.Message)"
}
Write-Host 'SUCCESS: NOVA STAY 43 Deluxe LIGHT & MATERIAL pass installed.' -ForegroundColor Green
Write-Host 'Changed: RoomWalk3D.jsx, RoomWalk3D.css and 6 new PBR textures.'
Write-Host "Backup: $backup"
Write-Host 'Express, Postgres, room availability and booking files are untouched.'
Write-Host 'Now run: cd client; npm.cmd run build; cd ..'
Write-Host 'Reload http://localhost:5173 with Ctrl+Shift+R; test the 3D walk before commit.'
