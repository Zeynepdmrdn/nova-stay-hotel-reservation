# Restore exactly the backup created by the most recent 42 installation.
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$ptr=Join-Path $PSScriptRoot 'SON_YEDEK_KONUMU.txt'
if (!(Test-Path $ptr)) { throw 'Backup reference file not found. No changes made.' }
$backup=(Get-Content $ptr -Raw).Trim()
if (!(Test-Path $backup) -or !(Split-Path -Leaf $backup).StartsWith('NOVA_STAY_42_YEDEK_')) {
  throw 'Backup folder is invalid. Nothing restored.'
}
$src=Join-Path $project 'client\src'
$tex=Join-Path $project 'client\public\room3d\textures'
foreach ($n in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  if (!(Test-Path (Join-Path $backup $n))) { throw "Backup incomplete: $n. Nothing restored." }
}
foreach ($n in @('oak-floor.jpg','oak-floor-height.jpg')) {
  if (!(Test-Path (Join-Path $backup $n))) { throw "Backup incomplete: $n. Nothing restored." }
}
foreach ($n in @('RoomWalk3D.jsx','RoomWalk3D.css')) { Copy-Item (Join-Path $backup $n) (Join-Path $src $n) -Force }
foreach ($n in @('oak-floor.jpg','oak-floor-height.jpg')) { Copy-Item (Join-Path $backup $n) (Join-Path $tex $n) -Force }
Write-Host 'Restored previous 41 files and floor textures.' -ForegroundColor Green
Write-Host "Backup used: $backup"
Write-Host 'Run: cd client; npm.cmd run build; cd ..'
