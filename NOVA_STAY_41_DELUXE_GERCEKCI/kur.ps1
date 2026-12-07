# NOVA STAY 41 - Deluxe room material, layout and light upgrade.
# Run from project root: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\NOVA_STAY_41_DELUXE_GERCEKCI\kur.ps1
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$dest = Join-Path $project 'client\src'
$source = Join-Path $PSScriptRoot 'client\src'
$target = Join-Path $dest 'RoomWalk3D.jsx'
$explorer = Join-Path $dest 'HotelRoomExplorer.jsx'
if (!(Test-Path $target) -or !(Test-Path $explorer)) {
  throw 'RoomWalk3D or HotelRoomExplorer missing. This patch requires your existing NOVA STAY 40 project.'
}
$installedSource = [IO.File]::ReadAllText($target)
if ($installedSource.Contains('NOVA STAY 41')) {
  Write-Host '41 is already installed. Not installing a second time.' -ForegroundColor Yellow
  exit 0
}
if (!$installedSource.Contains('function createRoom') -or !$installedSource.Contains('function loadPremiumModels')) {
  throw 'Unrecognized room viewer version. Existing files were not modified.'
}
if (!([IO.File]::ReadAllText($explorer)).Contains('RoomWalk3D')) {
  throw 'Room explorer is not connected to the tour. No changes made.'
}
foreach ($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  if (!(Test-Path (Join-Path $source $name))) { throw "Installer missing $name" }
}
$backup = Join-Path $project ('NOVA_STAY_41_YEDEK_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory $backup -Force | Out-Null
foreach ($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  Copy-Item (Join-Path $dest $name) (Join-Path $backup $name) -Force
}
$textures = Join-Path $project 'client\public\room3d\textures'
New-Item -ItemType Directory $textures -Force | Out-Null
Get-ChildItem (Join-Path $PSScriptRoot 'client\public\room3d\textures') -File | ForEach-Object {
  Copy-Item $_.FullName (Join-Path $textures $_.Name) -Force
}
foreach ($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  Copy-Item (Join-Path $source $name) (Join-Path $dest $name) -Force
}
Write-Host '41. Deluxe room update installed. Existing room controls and booking flow preserved.' -ForegroundColor Green
Write-Host "Source backup: $backup"
# Optional professional CC0 glTF bed. The 3D room stays walkable even if download is blocked.
$modelsRoot = Join-Path $project 'client\public\room3d\models'
New-Item -ItemType Directory $modelsRoot -Force | Out-Null
$bedFile = Join-Path $modelsRoot 'luxury_king_bed.glb'
$hasBed = $false
if ((Test-Path $bedFile) -and (Get-Item $bedFile).Length -gt 100000) {
  $f=[IO.File]::OpenRead($bedFile)
  try { $bytes=New-Object byte[] 4; $null=$f.Read($bytes,0,4); $hasBed=([Text.Encoding]::ASCII.GetString($bytes) -eq 'glTF') }
  finally { $f.Dispose() }
}
if (!$hasBed) {
  $temp = "$bedFile.download"
  $url = 'https://cdn.mint.gg/owned-artifacts/e96fba7b6c6614476ae983f369595ffceb58e0e01e67b7a42f4dbd2544a98f70'
  try {
    Invoke-WebRequest -Uri $url -OutFile $temp -TimeoutSec 75 -Headers @{'User-Agent'='NOVA-STAY-School-Project/1.0'}
    if ((Get-Item $temp).Length -lt 100000) { throw 'Downloaded file is unusually small' }
    $f=[IO.File]::OpenRead($temp)
    try { $bytes=New-Object byte[] 4; $null=$f.Read($bytes,0,4); if ([Text.Encoding]::ASCII.GetString($bytes) -ne 'glTF') { throw 'Downloaded file is not a GLB' } }
    finally { $f.Dispose() }
    Move-Item $temp $bedFile -Force
    $hasBed=$true
  } catch {
    Write-Warning "Optional CC0 3D bed could not be downloaded: $($_.Exception.Message)"
    if (Test-Path $temp) { Remove-Item $temp -Force }
  }
}
if ($hasBed) { Write-Host 'Professional CC0 bed model: installed' -ForegroundColor Green }
else { Write-Host 'Bed will use detailed 3D fallback (the other 3 CC0 models remain unchanged).' -ForegroundColor Yellow }
Write-Host 'Now run: cd client; npm.cmd run build; cd ..'
Write-Host 'Test walking with W/A/S/D; do not commit until you inspect the visuals.'
