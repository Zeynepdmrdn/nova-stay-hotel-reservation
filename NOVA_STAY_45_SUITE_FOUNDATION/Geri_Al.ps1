# Restore only the RoomWalkOther3D.jsx backup created by the latest NOVA 45 install.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$record = Join-Path $PSScriptRoot 'SON_YEDEK.txt'
if(!(Test-Path $record)){ throw 'No install backup reference found.' }
$backup = [IO.File]::ReadAllText($record).Trim()
$source=Join-Path $backup 'RoomWalkOther3D.jsx'
$target=Join-Path $project 'client\src\RoomWalkOther3D.jsx'
if(!(Test-Path $source)){ throw "Backup missing: $source" }
Copy-Item $source $target -Force
Write-Host 'Previous RoomWalkOther3D.jsx restored; run npm.cmd run build.' -ForegroundColor Green
