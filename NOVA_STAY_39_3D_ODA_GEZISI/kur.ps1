# NOVA STAY 39 - deluxe room spatial 3D walkthrough. Run from project root.
# Safe: does not touch backend, PostgreSQL, user data, other room types, or reservations.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$src = Join-Path $PSScriptRoot 'client\src'
$client = Join-Path $project 'client'
$dest = Join-Path $client 'src'
$explorer = Join-Path $dest 'HotelRoomExplorer.jsx'
$package = Join-Path $client 'package.json'
if (-not (Test-Path $explorer) -or -not (Test-Path $package)) {
  throw 'client/src/HotelRoomExplorer.jsx veya client/package.json yok. Paketi proje ana klasorune tasiyin.'
}
foreach ($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  if (-not (Test-Path (Join-Path $src $name))) { throw "ZIP eksik: $name" }
}
$original = [IO.File]::ReadAllText($explorer)
if ($original.Contains('import RoomWalk3D from')) {
  Write-Host '39. surum zaten ekli. Ikinci kez kurulmayacak.' -ForegroundColor Yellow
  exit 0
}
# Only patch known anchors in 38. No guessing or overwriting unexpected edits.
$changes = @(
  @{ old='import "./HotelRoomExplorer.css";'; new="import `"./HotelRoomExplorer.css`";`nimport RoomWalk3D from `"./RoomWalk3D`";" },
  @{ old='const money ='; new="const canTour = (room) => /deluxe|delüks/i.test(String(room?.name || `"`"));`n`nconst money =" },
  @{ old='className={page === "explore" ? "nrx-step-current" : "nrx-step-done"}'; new='className={page === "explore" || page === "tour" ? "nrx-step-current" : "nrx-step-done"}' },
  @{ old='className={page !== "explore" ? "nrx-step-current" : ""}'; new='className={page === "checkout" || page === "success" ? "nrx-step-current" : ""}' },
  @{ old='              <button className="nrx-cta" type="button" onClick={() => { setError(""); setPage("checkout"); }}>Bu Odayı Seç <span aria-hidden="true">→</span></button>'; new=('              {canTour(activeRoom) && <button className="nrx-cta" type="button" onClick={() => { setError(""); setPage("tour"); }}>✦ Odaya Gir · 3B Gezi <span aria-hidden="true">→</span></button>}' + [Environment]::NewLine + '              <button className={canTour(activeRoom) ? "nrx-secondary" : "nrx-cta"} type="button" onClick={() => { setError(""); setPage("checkout"); }}>Bu Odayı Seç <span aria-hidden="true">→</span></button>') },
  @{ old='      {page === "checkout" && ('; new=('      {page === "tour" && <RoomWalk3D room={activeRoom} onBack={() => setPage("explore")} onChoose={() => { setError(""); setPage("checkout"); }} />}' + [Environment]::NewLine + [Environment]::NewLine + '      {page === "checkout" && (') }
)
$modified = $original
foreach($change in $changes) {
  if(-not $modified.Contains($change.old)) {
    throw ('Beklenen baglanti bulunamadi: ' + $change.old.Substring(0, [Math]::Min($change.old.Length,70)) + '. Hicbir dosya degistirilmedi.')
  }
  $modified = $modified.Replace($change.old,$change.new)
}
$backup = Join-Path $project ('NOVA_STAY_39_YEDEK_' + (Get-Date -Format 'yyyyMMdd_HHmmss'))
New-Item -ItemType Directory -Path $backup -Force | Out-Null
Copy-Item $explorer (Join-Path $backup 'HotelRoomExplorer.jsx')
Copy-Item $package (Join-Path $backup 'package.json')
$lock = Join-Path $client 'package-lock.json'
if(Test-Path $lock) { Copy-Item $lock (Join-Path $backup 'package-lock.json') }
foreach($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) {
  $old = Join-Path $dest $name
  if(Test-Path $old) { Copy-Item $old (Join-Path $backup $name) }
}
Write-Host 'Three.js kuruluyor (3B hareket icin gerekli)...' -ForegroundColor Cyan
Push-Location $client
try {
  & npm.cmd install --save three
  if ($LASTEXITCODE -ne 0) { throw 'npm install three basarisiz. Kaynak dosyalar degistirilmedi.' }
} finally { Pop-Location }
# Change the Explorer only after npm dependency succeeded.
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($explorer,$modified,$utf8)
foreach($name in @('RoomWalk3D.jsx','RoomWalk3D.css')) { Copy-Item (Join-Path $src $name) (Join-Path $dest $name) -Force }
Write-Host 'BASARILI: Deluxe 3B oda gezisi eklendi (4 gercek kamera konumu).' -ForegroundColor Green
Write-Host "Yedek: $backup"
Write-Host 'Kontrol: cd client; npm.cmd run build; cd ..'
Write-Host 'Sonra: otel girisi > resepsiyon > uygun odalar > Deluxe > Odaya Gir'
Write-Host 'Git commit icin henuz bekleyin; once sahneyi test edin.'
