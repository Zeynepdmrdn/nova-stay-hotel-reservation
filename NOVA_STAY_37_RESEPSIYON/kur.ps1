# NOVA STAY - 37. gelistirme: mevcut HotelEntrance ve App.jsx icine resepsiyon bagla.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$src = Join-Path $PSScriptRoot 'client\src'
$dest = Join-Path $project 'client\src'
$app = Join-Path $dest 'App.jsx'
$entrance = Join-Path $dest 'HotelEntrance.jsx'
$entranceCss = Join-Path $dest 'HotelEntrance.css'
if (-not (Test-Path $app) -or -not (Test-Path $entrance) -or -not (Test-Path $entranceCss)) {
  throw 'App.jsx veya HotelEntrance dosyalari bulunamadi. ZIP klasorunu proje ana klasorune yerlestirin.'
}
$appText = [IO.File]::ReadAllText($app).Replace("`r`n", "`n")
$entranceText = [IO.File]::ReadAllText($entrance).Replace("`r`n", "`n")
if ($appText.Contains('onRoomsFound={')) {
  throw 'Resepsiyon baglantisi zaten App.jsx dosyasinda var. Kurulum ikinci kez calistirilmadi.'
}
if (-not $appText.Contains('<HotelEntrance />')) {
  throw 'App.jsx icinde <HotelEntrance /> bulunamadi. Dosya degistirilmedi; kurulum yapisini kontrol edin.'
}
if (-not $entranceText.Contains('export default function HotelEntrance() {') -or -not $entranceText.Contains('            <div className="nse-tour-info" aria-live="polite">')) {
  throw 'HotelEntrance.jsx beklenen surumden farkli; dosyalar degistirilmedi. Manuel kurulum icin README dosyasina bakin.'
}
# Kullanici degisikliklerini korumak icin giris dosyasini yerinde ve sinirli bicimde yamala.
$entranceText = $entranceText.Replace('import "./HotelEntrance.css";', ('import "./HotelEntrance.css";' + "`n" + 'import HotelReception from "./HotelReception";'))
$entranceText = $entranceText.Replace('export default function HotelEntrance() {', 'export default function HotelEntrance({ onRoomsFound, initialCheckIn, initialCheckOut, initialGuests, apiUrl }) {')
$entranceText = $entranceText.Replace('const exitHotel = () => {', 'const exitHotel = (restoreFocus = true) => {')
$entranceText = $entranceText.Replace('window.requestAnimationFrame(() => enterRef.current?.focus());', 'if (restoreFocus) window.requestAnimationFrame(() => enterRef.current?.focus());')
$handler = @'
  const viewAvailableRooms = (selection) => {
    onRoomsFound?.(selection);
    exitHotel(false);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById("rooms")?.scrollIntoView({
          behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth"
        });
      });
    });
  };

'@
$handler = $handler.Replace('\"','"')
$entranceText = $entranceText.Replace('  const switcher = (inside = false) => (',($handler + "`n" + '  const switcher = (inside = false) => ('))
$startMark = '            <div className="nse-tour-info" aria-live="polite">'
$start = $entranceText.IndexOf($startMark)
$endMark = "`n          </div>`n        </div>`n      )}`n    </section>"
$end = $entranceText.IndexOf($endMark, $start)
if ($start -lt 0 -or $end -le $start) { throw 'Resepsiyon yerlestirme yeri bulunamadi; dosyalar degistirilmedi.' }
$panel = @'
            <div className="nse-tour-info" aria-live="polite">
              {stage === "opening" ? (
                <>
                  <span className="nse-eyebrow">SANAL OTEL TURU · GİRİŞ</span>
                  <h3>Kapılar açılıyor…</h3>
                  <p>Zeytin ağaçlarının arasından resepsiyona doğru ilerliyorsunuz.</p>
                  <div className="nse-progress" aria-hidden="true"><span /></div>
                </>
              ) : (
                <>
                  <HotelReception
                    apiUrl={apiUrl}
                    initialCheckIn={initialCheckIn}
                    initialCheckOut={initialCheckOut}
                    initialGuests={initialGuests}
                    onRoomsFound={viewAvailableRooms}
                  />
                  <div className="nse-actions nse-tour-actions">
                    <a className="nse-secondary" href="#booking" onClick={() => exitHotel(false)}>Hızlı Rezervasyon</a>
                  </div>
                </>
              )}
              <div className="nse-mode-title">Ortam ışığını değiştir</div>
              {switcher(true)}
              <span className="nse-hint">Aynı otel, aynı rezervasyon sistemi. Bu ekran sadece keşfi kolaylaştırır.</span>
            </div>
'@
$entranceText = $entranceText.Substring(0,$start) + $panel + $entranceText.Substring($end)
# React App'te state birligi: resepsiyondan gelen gercek API sonucunu var olan oda kartlarina tasi.
$appReplacement = @'
<HotelEntrance
        apiUrl={API_URL}
        initialCheckIn={checkIn}
        initialCheckOut={checkOut}
        initialGuests={guests}
        onRoomsFound={({ checkIn: arrival, checkOut: departure, guests: count, rooms: foundRooms }) => {
          searchVersion.current += 1;
          setSearching(false);
          setCheckIn(arrival);
          setCheckOut(departure);
          setGuests(count);
          setAvailableRooms(foundRooms);
          setSelectedRoom(null);
          setBookingStatus(null);
          setMessage(`${foundRooms.length} müsait oda tipi bulundu!`);
        }}
      />
'@
$appText = $appText.Replace('<HotelEntrance />',$appReplacement)
# Son guvenlik on kontrolleri: orijinal dosyalara henuz yazilmadi.
if (-not $appText.Contains('onRoomsFound={') -or -not $entranceText.Contains('<HotelReception') -or -not $entranceText.Contains('viewAvailableRooms')) {
  throw 'Kod ekleme dogrulanamadi; dosyalar degistirilmedi.'
}
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$backup = Join-Path $project "NOVA_STAY_37_YEDEK_$stamp"
New-Item -ItemType Directory -Path $backup -Force | Out-Null
Copy-Item $app (Join-Path $backup 'App.jsx') -Force
Copy-Item $entrance (Join-Path $backup 'HotelEntrance.jsx') -Force
Copy-Item $entranceCss (Join-Path $backup 'HotelEntrance.css') -Force
$encoding = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($app,$appText,$encoding)
[IO.File]::WriteAllText($entrance,$entranceText,$encoding)
Copy-Item (Join-Path $src 'HotelReception.jsx') (Join-Path $dest 'HotelReception.jsx') -Force
Copy-Item (Join-Path $src 'HotelReception.css') (Join-Path $dest 'HotelReception.css') -Force
Write-Host "BASARILI: 37. resepsiyon eklendi. Yedek klasoru: $backup" -ForegroundColor Green
Write-Host 'Test: cd client; npm.cmd run build'
