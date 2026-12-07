# Restores just the explorer and optional previous Standard/Suite component.
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$marker=Join-Path $PSScriptRoot 'SON_YEDEK.txt'
if(!(Test-Path $marker)){throw 'No recorded 44 backup. No changes made.'}
$backup=([IO.File]::ReadAllText($marker)).Trim()
$source=Join-Path $backup 'HotelRoomExplorer.jsx'
if(!(Test-Path $source)){throw "Missing backup: $source"}
$dest=Join-Path $project 'client\src'
Copy-Item $source (Join-Path $dest 'HotelRoomExplorer.jsx') -Force
$prior=Join-Path $backup 'RoomWalkOther3D.jsx'
$target=Join-Path $dest 'RoomWalkOther3D.jsx'
if(Test-Path $prior){Copy-Item $prior $target -Force}
else{Remove-Item $target -Force -ErrorAction SilentlyContinue}
Write-Host '44 changes rolled back; Deluxe and backend were untouched.' -ForegroundColor Green
