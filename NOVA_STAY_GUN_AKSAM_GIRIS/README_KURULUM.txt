NOVA STAY - Zarif Otel Girisi (GUN / AKSAM)
============================================

1) ZIP'i ac, NOVA_STAY_GUN_AKSAM_GIRIS klasorunu hotel-reservation-system icine tasi.
2) VS Code terminalinde proje ana klasorunden:

   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\NOVA_STAY_GUN_AKSAM_GIRIS\kur.ps1

3) Sonra:

   cd client
   npm.cmd run build
   npm.cmd run dev

4) http://localhost:5173 sayfasinda Otelin Kapisini Ac.

NELER VAR?
- Tek otel, tek bronz cam kapi: yavasca iki yana acilir.
- 07:00-18:59 gunduz, 19:00-06:59 aksam (kullanicinin cihaz yerel saati).
- Otomatik/Gunduz/Aksam dugmesiyle gorunum elle denenebilir.
- Otel tabelasi, zeytin agaclari, fenerler ve resepsiyon dogal gorunumde korunur.
- Oda kesfi ve hizli rezervasyon eskisi gibi devam eder.
- React/Express/JWT/PostgreSQL kodlari degistirilmez.
- Kucuk hareket ve erisilebilirlik ayarlari mevcuttur.

GUVENLIK / KURULUM
- App.jsx dosyasi degistirilmeden once TEMP icine yedeklenir.
- Betik sadece virtual-hotel bolumunu bilesene cevirir, mevcut HotelEntrance varsa sadece gunceller.
- Eski VirtualLobby dosyalari silinmez, ancak yeni gorunumda kullanilmaz.
- Once tarayicida ve mobil gorunumde test et, sonra commit at.
- NOT: Bu bir gercek 3D motoru degil; gorsel tabanli animasyonlu giristir.

MANUEL KURULUM (script calismazsa):
1) client/src/HotelEntrance.jsx ve HotelEntrance.css dosyalarini projedeki client/src/ icine kopyala.
2) client/public/entrance altindaki 6 dosyayi projenin client/public/entrance klasorune kopyala.
3) App.jsx importlarina: import HotelEntrance from "./HotelEntrance";
4) App.jsx icinde <section className="virtual-hotel" id="virtual-hotel"> ... </section>
   bolumunu <HotelEntrance /> olarak degistir.
5) Eski VirtualLobby importunu kullanim kalmadiysa kaldir.
6) cd client; npm.cmd run build
