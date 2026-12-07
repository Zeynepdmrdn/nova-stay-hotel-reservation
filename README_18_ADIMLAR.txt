NOVA STAY - 18. COMMIT / ADMIN PANELI

KOPYALAMA
1. ZIP icindeki client/src/App.jsx dosyasini mevcut App.jsx ile degistir.
2. client/src/AdminDashboard.jsx ve AdminDashboard.css dosyalarini client/src/ icine koy.
3. server/routes/admin.js dosyasini mevcut server/routes/admin.js ile degistir.
4. Klasorleri tamamen silme; yalnizca ilgili dosyalari kopyala.

ONEMLI KONTROL (server/index.js)
Su iki satir Express uygulamasinin app.listen satirindan ONCE bulunmali:
app.use("/api/auth", require("./routes/auth"));
app.use("/api/admin", require("./routes/admin"));
Zaten varsa ikinci kez ekleme.

CALISTIRMA
PostgreSQL acik olmalidir.
Backend: Ana proje klasorunde node server/index.js
Frontend: client klasorunde npm.cmd run dev

TEST
localhost:5173 > ust menudeki Yonetim > Admin e-posta/sifrenle giris.
Yonetim API'si yalnizca admin rolune izin verir. Giris sayfasi herkese gorunebilir.
Rezervasyon Listesi > Detay > Onayla / Iptal Et.
Sadece iptal edilmis rezervasyon silinebilir (geri alinamaz).
Yonetim ekraninda 20 kayit/sayfa pagination vardir.

GIT (basarili testten SONRA)
git add client/src/App.jsx client/src/AdminDashboard.jsx client/src/AdminDashboard.css server/routes/admin.js
git status --short
git commit -m "feat: build admin reservation management dashboard"
git push origin main

NOT: Bu ZIP server/index.js, DB dosyalari veya .env icermiyor. Mevcut kodlari koru.
