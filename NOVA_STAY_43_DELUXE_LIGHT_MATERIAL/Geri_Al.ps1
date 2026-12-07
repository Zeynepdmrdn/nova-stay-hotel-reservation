# Revert only NOVA STAY 43 changed files to their 42 versions.
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$location=Join-Path $PSScriptRoot 'SON_YEDEK_KONUMU.txt'
if (!(Test-Path $location)) {throw 'No 43 backup record found. Nothing changed.'}
$backup=([IO.File]::ReadAllText($location)).Trim()
if (!(Test-Path (Join-Path $backup 'src\RoomWalk3D.jsx'))) { throw 'Backup missing. Nothing changed.' }
$destSrc=Join-Path $project 'client\src'
$destTextures=Join-Path $project 'client\public\room3d\textures'
foreach($n in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  Copy-Item (Join-Path (Join-Path $backup 'src') $n) (Join-Path $destSrc $n) -Force
}
foreach($n in @('limestone-floor-color.jpg','limestone-floor-normal.jpg','limestone-floor-height.jpg','limestone-floor-roughness.jpg','rug-weave-color.jpg','rug-weave-height.jpg')) {
  $old=Join-Path (Join-Path $backup 'textures') $n
  if(Test-Path $old) {Copy-Item $old (Join-Path $destTextures $n) -Force}
  else {Remove-Item (Join-Path $destTextures $n) -Force -ErrorAction SilentlyContinue}
}
Write-Host 'SUCCESS: previous RoomWalk3D code and textures restored.' -ForegroundColor Green
Write-Host 'Reload the browser with Ctrl+Shift+R.'
