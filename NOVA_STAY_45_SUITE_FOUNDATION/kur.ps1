# NOVA STAY 45 / Suite 3D foundation
# Install from hotel-reservation-system/NOVA_STAY_45_SUITE_FOUNDATION
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$source = Join-Path $PSScriptRoot 'client\src\RoomWalkOther3D.jsx'
$target = Join-Path $project 'client\src\RoomWalkOther3D.jsx'
$deluxe = Join-Path $project 'client\src\RoomWalk3D.jsx'
$explorer = Join-Path $project 'client\src\HotelRoomExplorer.jsx'
$modelsRoot = Join-Path $project 'client\public\room3d\models'
$texRoot = Join-Path $project 'client\public\room3d\textures'

foreach($f in @($source,$target,$deluxe,$explorer)){
  if (!(Test-Path $f)) { throw "Required file missing: $f" }
}
$branch = (& git -C $project branch --show-current).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Git branch check failed; no changes made.' }
if ($branch -ne 'feature/realistic-room-foundation') {
  throw "Safety check: branch is '$branch'. Switch to feature/realistic-room-foundation first. No changes made."
}
$original = [IO.File]::ReadAllText($target)
if ($original.Contains('NOVA STAY 45')) {
  Write-Host 'NOVA STAY 45 is already installed; no changes made.' -ForegroundColor Yellow
  exit 0
}
if (!$original.Contains('NOVA STAY 44') -or !$original.Contains('export default function RoomWalkOther3D')) {
  throw 'RoomWalkOther3D.jsx is not the expected version 44. No changes made.'
}
if (!$original.Contains('RoomWalk3D.css')) { throw 'Expected room CSS import missing. No changes made.' }
foreach($asset in @(
  (Join-Path $texRoot 'linen-cream.jpg'),
  (Join-Path $texRoot 'fabric-height.jpg'),
  (Join-Path $texRoot 'walnut-panels.jpg'),
  (Join-Path $texRoot 'olive-velvet.jpg'),
  (Join-Path $texRoot 'limestone-floor-color.jpg'),
  (Join-Path $modelsRoot 'modern_arm_chair_01\modern_arm_chair_01_1k.gltf'),
  (Join-Path $modelsRoot 'modern_coffee_table_02\modern_coffee_table_02_1k.gltf'),
  (Join-Path $modelsRoot 'potted_plant_01\potted_plant_01_1k.gltf')
)) {
  if (!(Test-Path $asset)) { throw "Missing existing 40-43 asset: $asset. No changes made." }
}
$new = [IO.File]::ReadAllText($source)
foreach($required in @('Suite foundation','collisionBarriers','minibar(','wardrobe(','modern_arm_chair_01')) {
  if (!$new.Contains($required)) { throw "New source validation failed: $required" }
}
$backup = Join-Path $project ('NOVA_STAY_45_YEDEK_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Force -Path $backup | Out-Null
Copy-Item $target (Join-Path $backup 'RoomWalkOther3D.jsx') -Force
$temp = "$target.nova45.tmp"
try {
  Copy-Item $source $temp -Force
  Move-Item $temp $target -Force
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'SON_YEDEK.txt'),$backup,$utf8)
} catch {
  Copy-Item (Join-Path $backup 'RoomWalkOther3D.jsx') $target -Force
  Remove-Item $temp -Force -ErrorAction SilentlyContinue
  throw "Install failed; previous file restored. $($_.Exception.Message)"
}
Write-Host 'SUCCESS: Suite 45 foundation installed. Standard 44 + Deluxe 43 untouched.' -ForegroundColor Green
Write-Host 'Updated only client/src/RoomWalkOther3D.jsx'
Write-Host 'New: resized suite, furnished lounge + bedroom, wardrobe/minibar, scene-linked collisions.'
Write-Host "Backup: $backup"
Write-Host 'Now: cd client; npm.cmd run build; cd ..'
Write-Host 'Test Suite walk, passage, furniture collisions, availability and booking before committing.'
