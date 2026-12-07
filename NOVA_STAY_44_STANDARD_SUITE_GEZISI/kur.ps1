# NOVA STAY 44: Standard + Suite walkable 3D rooms.
# Safely patches only the existing explorer and adds one new JSX component.
# Must be placed at: hotel-reservation-system/NOVA_STAY_44_STANDARD_SUITE_GEZISI/
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$src = Join-Path $project 'client\src'
$explorer = Join-Path $src 'HotelRoomExplorer.jsx'
$deluxe = Join-Path $src 'RoomWalk3D.jsx'
$nextFile = Join-Path $src 'RoomWalkOther3D.jsx'
$source = Join-Path $PSScriptRoot 'client\src\RoomWalkOther3D.jsx'
$models = Join-Path $project 'client\public\room3d\models'
$textures = Join-Path $project 'client\public\room3d\textures'
foreach ($file in @($explorer,$deluxe,$source)) {
  if (!(Test-Path $file)) { throw "Required project file missing: $file" }
}
foreach ($file in @('oak-floor.jpg','linen-cream.jpg','limestone-floor-color.jpg','rug-weave-color.jpg','plaster.jpg','balcony-vista.jpg')) {
  if (!(Test-Path (Join-Path $textures $file))) { throw "Missing 41/43 room texture: $file. No change made." }
}
if (!(Test-Path $models)) { throw '3D model directory is missing. 40/43 assets must already be installed.' }
$original = [IO.File]::ReadAllText($explorer)
if ($original.Contains('NOVA STAY 44 - Standard and Suite')) {
  Write-Host '44 already connected. Nothing changed.' -ForegroundColor Yellow
  exit 0
}
if (!$original.Contains('import RoomWalk3D from "./RoomWalk3D";')) {
  throw 'Expected 39-43 explorer import not found. No change made.'
}
$canMatches = [regex]::Matches($original, '(?m)^[ \t]*const canTour\s*=[^\r\n]*')
$tourMatches = [regex]::Matches($original, '(?m)^[ \t]*\{page === "tour" && <RoomWalk3D[^\r\n]*')
if ($canMatches.Count -ne 1 -or $tourMatches.Count -ne 1) {
  throw "Unexpected explorer structure ($($canMatches.Count) room matchers, $($tourMatches.Count) tour blocks). No changes made."
}
$oldCan = $canMatches[0].Value
$oldTour = $tourMatches[0].Value
$newCan = @'
// NOVA STAY 44 - Standard and Suite; choose only room types returned by availability.
const canTour = (room) => /standard|standart|suite|suit|süit|deluxe|delüks|deluks/i.test(String(room?.name || ""));
const roomTourKind = (room) => {
  const n = String(room?.name || "").toLocaleLowerCase("tr-TR");
  if (/standard|standart/.test(n)) return "standard";
  if (/suite|suit|süit/.test(n)) return "suite";
  return "deluxe";
};
'@
$newTour = @'
      {page === "tour" && (roomTourKind(activeRoom) === "deluxe"
        ? <RoomWalk3D room={activeRoom} onBack={() => setPage("explore")} onChoose={() => { setError(""); setPage("checkout"); }} />
        : <RoomWalkOther3D room={activeRoom} variant={roomTourKind(activeRoom)} onBack={() => setPage("explore")} onChoose={() => { setError(""); setPage("checkout"); }} />)}
'@
$modified = $original.Replace('import RoomWalk3D from "./RoomWalk3D";', "import RoomWalk3D from `"./RoomWalk3D`";`nimport RoomWalkOther3D from `"./RoomWalkOther3D`";")
$modified = $modified.Replace($oldCan, $newCan.TrimEnd("`r","`n"))
$modified = $modified.Replace($oldTour, $newTour.TrimEnd("`r","`n"))
if (!$modified.Contains('RoomWalkOther3D') -or !$modified.Contains('roomTourKind')) {
  throw 'Explorer patch validation failed. No changes made.'
}
$backup = Join-Path $project ('NOVA_STAY_44_YEDEK_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $backup -Force | Out-Null
Copy-Item $explorer (Join-Path $backup 'HotelRoomExplorer.jsx') -Force
$previous = Test-Path $nextFile
if ($previous) { Copy-Item $nextFile (Join-Path $backup 'RoomWalkOther3D.jsx') -Force }
try {
  Copy-Item $source $nextFile -Force
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  [IO.File]::WriteAllText($explorer, $modified, $utf8)
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'SON_YEDEK.txt'), $backup, $utf8)
} catch {
  Copy-Item (Join-Path $backup 'HotelRoomExplorer.jsx') $explorer -Force
  if ($previous) { Copy-Item (Join-Path $backup 'RoomWalkOther3D.jsx') $nextFile -Force }
  else { Remove-Item $nextFile -Force -ErrorAction SilentlyContinue }
  throw "Install failed and reverted: $($_.Exception.Message)"
}
Write-Host 'SUCCESS: Standard and Suite separate walkable 3D rooms are connected.' -ForegroundColor Green
Write-Host 'Deluxe 43, backend, PostgreSQL and reservation endpoints were not changed.'
Write-Host "Backup: $backup"
Write-Host 'Check: cd client; npm.cmd run build; cd ..'
Write-Host 'Test each: Hotel entrance -> Reception -> Available rooms -> Standard/Suite -> Odaya Gir.'
Write-Host 'IMPORTANT: Do NOT commit until both tours and booking buttons are tested.'
