NOVA STAY — 36. GELISTIRME: 2.5D LOBI
====================================

Bu ZIP yalnizca gorsel lobi tasarimini ekler.
Rezervasyon islemleri, Express API, PostgreSQL ve JWT degismez.

KURULUM (Windows PowerShell)
---------------------------
1. ZIP dosyasini indirip ayikla.
2. ZIP icindeki NOVA_STAY_36 klasorunu projenin KOK klasorune tasi:
   hotel-reservation-system/NOVA_STAY_36/kur.ps1
3. VS Code'da hotel-reservation-system terminalini ac.
4. Komutu calistir:

   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\NOVA_STAY_36\kur.ps1

   Bu betik mevcut App.jsx dosyanin yedegini TEMP klasorune alir.
   Sonra iki yeni dosyayi client/src altina koyar ve eski virtual-lobby
   blogunu <VirtualLobby /> ile degistirir. Baska kodlara dokunmaz.

5. Test et:

   cd client
   npm.cmd run build
   cd ..

6. Tarayicida http://localhost:5173 ac; "Otelin Kapisini Ac" ile lobiyi gor.
   375px ve masaustu ekranlarinda kontrol et.

7. Basariliysa commit:

   git add client/src/App.jsx client/src/VirtualLobby.jsx client/src/VirtualLobby.css
   git commit -m "feat: add immersive hotel lobby scene"
   git push origin main

SORUN YASARSAN — ELLE KURULUM
----------------------------
- client/src/VirtualLobby.jsx ve client/src/VirtualLobby.css dosyalarini
  ZIP icinden projedeki client/src klasorune kopyala.
- App.jsx en ustune su importu ekle:
  import VirtualLobby from "./VirtualLobby";
- App.jsx icinde <details className="virtual-door"> bolumunun
  icindeki ESKI <div className="virtual-lobby">...</div> blogunu
  komple su tek satirla degistir:
  <VirtualLobby />
- App.css dosyasini degistirme.

NOT: Bu bir 2.5D CSS sahnesidir; tam 3D motor/oyun degildir.
