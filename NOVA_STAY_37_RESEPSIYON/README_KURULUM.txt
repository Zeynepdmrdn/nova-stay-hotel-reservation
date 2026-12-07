NOVA STAY - 37. GELISTIRME / ETKILESIMLI RESEPSIYON
====================================================

HEDEF: Sanal otelin kapisi acildiktan sonra kullanici giris/cikis tarihini
ve misafir sayisini secer. GET /api/availability ile mevcut PostgreSQL
veritabanindan gercek musaitlik sorgulanir. Bulunan tipler mevcut oda kartlarina
aktarilir. Ikinci rezervasyon mekanizmasi olusturulmaz.

KURULUM (Windows PowerShell, proje ana klasorunden):
1. ZIP'i ayiklayin.
2. NOVA_STAY_37_RESEPSIYON klasorunu hotel-reservation-system icine koyun.
3. Terminal komutu:
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\NOVA_STAY_37_RESEPSIYON\kur.ps1
4. Test:
   cd client
   npm.cmd run build
   cd ..
5. Backend ve frontend acikken otel kapisini acin, tarihleri ve misafirleri
   secin, 'Uygun Odalari Bul' -> 'Uygun Odalari Kesfet' ile listeyi acin.

DOSYALAR / DEGISIKLIKLER:
- client/src/HotelReception.jsx (yeni)
- client/src/HotelReception.css (yeni)
- client/src/HotelEntrance.jsx (sinirli degisiklik)
- client/src/App.jsx (yalnizca HotelEntrance props baglantisi)
- Mevcut HotelEntrance.css, App.css ve entrance gorselleri KORUNUR.
- SQL, server, auth, admin ve rezervasyon endpointleri DEGISMEZ.
- Mevcut dosyalar once NOVA_STAY_37_YEDEK_tarih adli klasore yedeklenir.
- Betik uygun JSX isaretlerini bulamazsa hicbir degisiklik yapmadan durur.
- Betigi ikinci kez calistirmayin; ikinci calistirmada durmasi beklenir.

NOT: Oda kapilari ve acilan oda sahneleri 38. gelistirmede; bu pakette resepsiyon
formu, canli musaitlik sonucu ve var olan oda listesine aktarim hazirdir.
COMMIT: Gorunumu ve build'i kontrol ettikten sonra yalnizca:
  git add client/src/App.jsx client/src/HotelEntrance.jsx client/src/HotelReception.jsx client/src/HotelReception.css
  git commit -m "feat: add interactive reception and availability search"
  git push origin main

ZIP'teki 'NOVA_STAY_37_RESEPSIYON' klasorunu veya olusan yedek klasorunu
Git'e eklemeyin. 'git add .' kullanmayin.
