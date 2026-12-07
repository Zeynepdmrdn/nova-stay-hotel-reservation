# NOVA STAY 40 - premium Deluxe visuals. Move this extracted folder to project root, then run.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$source = Join-Path $PSScriptRoot 'client\src'
$destination = Join-Path $project 'client\src'
$modelsRoot = Join-Path $project 'client\public\room3d\models'
$textureDestination = Join-Path $project 'client\public\room3d\textures'
$explorer = Join-Path $destination 'HotelRoomExplorer.jsx'
if (-not (Test-Path $explorer) -or -not (Test-Path (Join-Path $destination 'RoomWalk3D.jsx'))) {
  throw '39.1 room tour is not installed. Need existing client/src/RoomWalk3D.jsx and HotelRoomExplorer.jsx.'
}
if (-not ([IO.File]::ReadAllText($explorer)).Contains('import RoomWalk3D from')) {
  throw 'HotelRoomExplorer is not connected to RoomWalk3D. No changes made.'
}
foreach ($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  if (-not (Test-Path (Join-Path $source $name))) { throw "Package missing: $name" }
}
# Avoid silently replacing an unrelated custom viewer.
$existing = [IO.File]::ReadAllText((Join-Path $destination 'RoomWalk3D.jsx'))
if (-not $existing.Contains('function createRoom') -or -not $existing.Contains('export default function RoomWalk3D')) {
  throw 'Existing RoomWalk3D has an unknown layout. No files changed.'
}
$backup = Join-Path $project ('NOVA_STAY_40_YEDEK_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $backup -Force | Out-Null
foreach ($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  Copy-Item (Join-Path $destination $name) (Join-Path $backup $name) -Force
}
# Install source changes and local linen texture. No backend files are touched.
foreach ($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  Copy-Item (Join-Path $source $name) (Join-Path $destination $name) -Force
}
New-Item -ItemType Directory -Path $textureDestination -Force | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'client\public\room3d\textures\linen-bump.png') (Join-Path $textureDestination 'linen-bump.png') -Force
Write-Host 'Source update installed. Fetching 3 CC0 furniture models from Poly Haven...' -ForegroundColor Cyan
New-Item -ItemType Directory -Path $modelsRoot -Force | Out-Null
$headers = @{ 'User-Agent' = 'NOVA-STAY-University-Project/1.0' }
$ids = @('modern_arm_chair_01','modern_coffee_table_02','potted_plant_01')
$ok = 0
foreach ($id in $ids) {
  try {
    $assetDir = Join-Path $modelsRoot $id
    New-Item -ItemType Directory -Path $assetDir -Force | Out-Null
    $metadata = Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$id" -Headers $headers -TimeoutSec 35
    $asset = $metadata.gltf.'1k'.gltf
    if ($null -eq $asset -or [string]::IsNullOrWhiteSpace($asset.url)) { throw "1k glTF metadata not found for $id" }
    $downloadSet = @{}
    $downloadSet["${id}_1k.gltf"] = $asset.url
    if ($null -ne $asset.include) {
      foreach($entry in $asset.include.PSObject.Properties) {
        $relative = [string]$entry.Name
        $value = $entry.Value
        $url = if ($value -is [string]) { $value } else { [string]$value.url }
        if ($url -and -not ([string]::IsNullOrWhiteSpace($relative))) {
          $downloadSet[$relative] = $url
        }
      }
    }
    foreach($relative in $downloadSet.Keys) {
      $norm = $relative.Replace('/', '\')
      if ([IO.Path]::IsPathRooted($norm) -or $norm.Contains('..') -or $norm.Contains(':')) { throw "Invalid relative file: $norm" }
      $target = Join-Path $assetDir $norm
      $parent = Split-Path $target -Parent
      if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
      if (-not (Test-Path $target) -or (Get-Item $target).Length -eq 0) {
        Invoke-WebRequest -Uri $downloadSet[$relative] -Headers $headers -TimeoutSec 60 -OutFile $target
      }
    }
    if ($downloadSet.Count -lt 2) { throw "Model has no referenced resources: $id" }
    Write-Host "Downloaded: $id ($($downloadSet.Count) files)" -ForegroundColor Green
    $ok += 1
  } catch {
    Write-Warning "Could not download $id : $($_.Exception.Message)"
  }
}
Write-Host "Downloaded $ok/3 textured CC0 models. Backup: $backup" -ForegroundColor Cyan
if ($ok -ne 3) {
  Write-Warning 'Some models could not download. The viewer will show its original fallback objects for missing models. Re-run the installer later to retry downloads.'
} else {
  Write-Host 'SUCCESS: all 3 real textured models are ready for offline rendering.' -ForegroundColor Green
}
Write-Host 'Next: cd client; npm.cmd run build; cd ..'
Write-Host 'No commit until a full room walk and 3/3 model indicator are verified.'
