# NOVA STAY

**Otel rezervasyon, 3B oda keşfi ve dijital check-in sistemi**

NOVA STAY, Web Programlama dersi kapsamında geliştirilen uçtan uca bir otel yönetimi demosudur. Misafirler oda tiplerini ve müsaitliği inceleyerek rezervasyon oluşturabilir; müşteriler hesaplarından rezervasyonlarını yönetebilir; otel yetkilileri yönetici panelinden onay ve giriş/çıkış işlemlerini gerçekleştirebilir.

**Geliştirici:** Zeynep Demireriden — Bilgisayar Mühendisliği

## Özellikler

| Modül | İşlevler |
| --- | --- |
| Otel ve oda keşfi | Sanal otel girişi, resepsiyon, Standard / Deluxe / Suite oda gezileri, kapılı oda içi banyolar |
| Rezervasyon | Tarih ve kapasite kontrolü, otel odası seçimi, ek hizmetler, sunucu tarafında toplam fiyat, çakışan rezervasyonları engelleme |
| Misafir ve müşteri | Üyeliksiz rezervasyon, kayıt ve giriş, isteğe bağlı hesap etkinleştirme, e-posta koduyla misafir rezervasyonunu hesaba bağlama |
| Rezervasyon yönetimi | Müşteriye ait kayıtları listeleme, koşullu tarih değiştirme ve iptal, tahmini varış saatiyle dijital check-in |
| Yönetici paneli | Rezervasyonları görüntüleme, onaylama ve iptal, dijital check-in onayı, fiziksel giriş ve çıkış, anlık bildirimler |
| E-posta | Ethereal geliştirme modu ve isteğe bağlı gerçek Gmail SMTP; rezervasyon belgesi, hesap daveti, doğrulama kodu ve durum bildirimleri |
| Güvenlik | JWT doğrulaması, veritabanından yönetici rolü kontrolü, sahiplik koşulları, istek sınırlama, bcrypt, hashlenmiş doğrulama kodları ve tokenlar |

3B odalar fiziksel bir otelin taranmış modelleri değil, etkileşimli örnek tasarımlardır.

## Teknolojiler ve mimari

- **Frontend:** React, Vite, JavaScript, CSS, Three.js
- **Backend:** Node.js, Express, Socket.IO, Nodemailer
- **Veritabanı:** PostgreSQL
- **Kimlik ve erişim:** JWT, bcrypt, Helmet, CORS, rate limiting

```text
React / Vite (localhost:5173)
          | HTTP JSON + Socket.IO
Express (localhost:3001)
          | SQL / transactions       | SMTP (opsiyonel)
PostgreSQL (nova_stay)                Gmail / Ethereal
```

`client/src` — kullanıcı arayüzü, 3B oda ve rezervasyon ekranları
`server/routes` — kimlik doğrulama, müşteri ve yönetici API'leri
`server/services` — hesap etkinleştirme, e-posta ve bildirimler
`database`, `server/migrations` — şema, örnek veriler ve migration'lar
`tests`, `scripts` — teslim kontrolleri ve yerel çalıştırma yardımcıları

## Yerel kurulum

Gereksinimler: Node.js ve npm (geliştirmede Node 24), PostgreSQL (geliştirmede PostgreSQL 19), Git. Windows PowerShell komutları aşağıdadır.

```powershell
git clone https://github.com/Zeynepdmrdn/nova-stay-hotel-reservation.git
cd nova-stay-hotel-reservation
git switch feature/realistic-room-foundation
npm.cmd --prefix server ci
npm.cmd --prefix client ci
```

### PostgreSQL ve ortam ayarları

Yeni bir **boş** `nova_stay` veritabanı oluşturun. Mevcut bir geliştirme veritabanını yeniden oluşturmayın veya üzerine seed çalıştırmayın. Mevcut kurulumlarda yalnızca eksik migration'ları uygulamadan önce yedek alın.

PostgreSQL çalışırken, `psql` PATH üzerinde değilse kendi PostgreSQL sürümünüzün `bin\psql.exe` yolunu kullanın. Örnek (Windows / PostgreSQL 19):

```powershell
$pg = "C:\Program Files\PostgreSQL\19\bin"
& "$pg\createdb.exe" -h 127.0.0.1 -U postgres -E UTF8 nova_stay
$files = @(
  "database/schema.sql",
  "database/seed.sql",
  "database/015_create_users.sql",
  "database/023_reservations_user_owner.sql",
  "database/026_prevent_double_booking.sql",
  "database/047_booking_extras.sql",
  "server/migrations/20261213_reservation_claim_codes.sql",
  "server/migrations/20261215_account_activation.sql",
  "server/migrations/20261218_unique_user_email.sql",
  "server/migrations/20261218_restore_checkins.sql",
  "server/migrations/20261222_fix_checkin_status.sql"
)
foreach ($file in $files) {
  & "$pg\psql.exe" -h 127.0.0.1 -U postgres -d nova_stay -v ON_ERROR_STOP=1 -f $file
  if ($LASTEXITCODE -ne 0) { throw "Migration basarisiz: $file" }
}
```

`server/.env.example` dosyasını **yalnızca mevcut .env yoksa** `server/.env` olarak kopyalayın; veritabanı bilgilerini düzenleyin. JWT için güçlü, benzersiz bir sır üretin:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Bu çıktıyı `JWT_SECRET` alanına yerel olarak yazın. Gerçek şifreleri, `.env` dosyasını ve veritabanı yedeklerini GitHub'a yüklemeyin. Admin hesabı yalnızca yetkili yerel veritabanı yöneticisi tarafından atanmalıdır; örnek admin şifresi kaynak kodda dağıtılmaz.

### Çalıştırma

İki ayrı terminalde proje kökünden:

```powershell
node server/index.js
```

```powershell
npm.cmd --prefix client run dev
```

Tarayıcı: http://localhost:5173
API sağlık kontrolü: http://localhost:3001/api/health

Varsayılan e-posta modu Ethereal'dir; iletiler gerçek posta kutusuna gitmez.

### Gerçek e-posta (yerel demo)

Google hesabında iki adımlı doğrulamayı etkinleştirip bir uygulama şifresi oluşturun. Tercihen ayrı bir proje Gmail hesabı kullanın. Normal backend'i durdurun; proje kökünden:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\scripts\start-real-mail.ps1"
```

Göndericiyi, kendi yetkili test alıcınızı ve uygulama şifresini terminalde girin. SMTP test e-postası kabul edilirse backend başlar. Kimlik bilgileri dosyaya yazılmaz; yalnızca çalıştırılan süreçlerde tutulur. İzin verilen tek alıcı ile gerçek gönderim yapılır. E-posta bağlantıları localhost içindir; dış cihazdan bağlantıyı açmak için canlı HTTPS kurulum gereklidir.

Google uygulama şifresi bilgisi: https://support.google.com/accounts/answer/185833

## API özeti

| İstek | İşlev |
| --- | --- |
| `GET /api/health`, `GET /api/db-health` | Sağlık ve veritabanı |
| `GET /api/rooms`, `GET /api/availability` | Oda ve müsaitlik |
| `POST /api/reservations` | Üyeliksiz rezervasyon |
| `POST /api/auth/login`, `POST /api/auth/register` | Kimlik doğrulama |
| `GET /api/customer/reservations`, `POST /api/customer/reservations` | Müşteriye ait rezervasyonlar |
| `POST /api/customer/reservation-claims/request`, `/verify` | Misafir rezervasyonu doğrulama |
| `POST /api/customer/reservations/:id/checkin` | Dijital check-in talebi |
| `PATCH /api/admin/reservations/:id/status` | Yönetici onay ve iptal |
| `PATCH /api/admin/reservations/:id/checkin/approve` | Dijital check-in onayı |
| `PATCH /api/admin/reservations/:id/checkin` | Fiziksel giriş ve çıkış |

## Test ve teslim

PostgreSQL ve geliştirme backend'i çalışırken, ayrı terminalden:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\scripts\run-final-checks.ps1"
```

Bu akış production frontend derlemesini, 25 genel kontrolü, 20 güvenlik kontrolünü, 16 güvenlik denetimini, 9 API smoke testini ve 7 SMTP mock testini çalıştırır (toplam 77 kontrol; bazıları örtüşür). Testler mevcut rezervasyonları değiştirmez. SMTP mock testleri gerçek e-posta göndermez. Oluşturulan JSON test raporları geçici klasöre yazılır.

**Uygulamalı demo:** kendi test hesabıyla rezervasyon oluştur → e-posta koduyla hesaba bağla → yönetici onayı → dijital check-in talebi → yönetici onayı → giriş/çıkış. Gerçek e-posta kutusundan bildirimleri doğrulayın.

## Kapsam ve sonraki adımlar

Bu sürüm yerel ders demosudur; herkese açık ticari yayına hazır olarak sunulmaz. Gerçek ödeme tahsilatı ve SMS servisi bulunmaz. Gmail SMTP yalnızca izinli test alıcısına gönderir. Kullanıcıya sunulan tutar ve konaklama verileri demo verileridir. Canlı kullanıma geçişte kurumsal e-posta göndericisi, doğrulanmış telefon/e-posta, HTTPS, oturum ve gizlilik politikaları, ödeme altyapısı, kalıcı bildirim kuyruğu, yedekleme ve geri yükleme otomasyonu ve izole ortamda kapsamlı yetkilendirme/eşzamanlılık testleri gereklidir.

Otomatik kontroller ve yerel uygulamalı testler güvenlik konusunda kanıt sağlar, ancak kapsamlı sızma testi veya üretim sertifikası değildir.
