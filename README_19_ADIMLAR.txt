NOVA STAY - 19. COMMIT: REZERVASYON ARAMA, FILTRELEME, SAYFALAMA
==================================================================
Bu paket 18. commit uzerindeki calisan dosyalardan hazirlandi.

1) ZIP'i ayiklayin. server ve client klasorlerini projenizin ana
   klasorune kopyalayip klasorleri BIRLESTIRIN. Mevcut klasorleri silmeyin.
   Degisecek 3 dosya:
   - server/routes/admin.js
   - client/src/AdminDashboard.jsx
   - client/src/AdminDashboard.css
   App.jsx, veritabani ve diger dosyalara dokunmayin.

2) PostgreSQL'in calistigindan emin olun, backend'i yeniden baslatin:
   node server/index.js
   Frontend acik degilse yeni terminalde:
   cd client
   npm.cmd run dev

3) http://localhost:5173/ > Yonetim > admin hesabi ile giris yapin.
   ARA:
     "Zeynep" -> misafir adina gore
     "@gmail.com" -> e-posta parcasina gore
     "#4" -> rezervasyon numarasina gore
   DURUM FILTRESI: Tumu / Onay bekleyen / Onaylanan / Iptal edilen.
   TEMIZLE ile aramayi kaldirin.
   Arama ve durum filtresi birlikte calisir; sayfalama sunucu tarafindadir.
   Toplam sayi secili arama + filtreye gore hesaplanir.

4) Basarili testten sonra ana proje klasorunde:
   git add server/routes/admin.js client/src/AdminDashboard.jsx client/src/AdminDashboard.css
   git status --short
   git commit -m "feat: add reservation search and combined filters"
   git push origin main

NOT: Gecici README_19_ADIMLAR.txt dosyasini teslim zip'ine koymayin.
Gizli .env dosyasi ve node_modules commitlenmemelidir.
