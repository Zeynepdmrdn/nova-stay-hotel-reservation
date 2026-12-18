const { sendActivationEmail } = require("./services/accountActivation");

const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const cors = require("cors");
const pool = require("./db");
const { createServer } = require("node:http");
const { setupRealtime, emitToAdmins } = require("./realtime");
const {
  sendBookingInvitation,
  guestAccessRouter
} = require("./services/bookingInviteEmail");



const app = express();
app.use(helmet({
  strictTransportSecurity:
    process.env.NODE_ENV === "production"
      ? { maxAge: 31536000 }
      : false
}));
const httpServer = createServer(app);
setupRealtime(httpServer);
const PORT = 3001;
const { validGuestCount, validateStay } = require("./lib/bookingValidation");
const { quoteExtras } = require("./lib/bookingExtras");

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || "http://localhost:5173"
}));
app.use(express.json({ limit: "20kb" }));
// Limit automated account-creation attempts without affecting existing login or booking flows.
app.use("/api/auth/register", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Cok fazla kayit denemesi. Lutfen daha sonra tekrar deneyin." }
}));

app.use("/api/auth/login", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Cok fazla giris denemesi. Lutfen daha sonra tekrar deneyin."
  }
}));

app.use("/api/auth", require("./routes/auth"));
app.use("/api/account-activation", require("./services/accountActivation").router);
app.use("/api/admin", require("./routes/admin"));
app.use("/api/customer", require("./routes/customerReservations"));
app.use("/guest-reservation", guestAccessRouter);
app.use("/api/customer", require("./routes/claimFromLink"));
app.use("/api/customer", require("./routes/reservationClaim"));
app.use("/api/customer", require("./routes/reschedule48"));
// 1. Backend kontrolü
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "NOVA STAY Backend calisiyor!"
  });
});

// 2. Oda fotoğrafları
const roomImages = {
  "Standard Oda":
    "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=900",
  "Deluxe Oda":
    "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=900",
  "Suite Oda":
    "https://images.unsplash.com/photo-1591088398332-8a7791972843?w=900"
};

// 3. Odaları PostgreSQL'den getir
app.get("/api/rooms", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        rt.id,
        rt.name,
        rt.description,
        rt.capacity,
        rt.price_per_night AS price,
        COUNT(r.id)::int AS room_count
      FROM room_types rt
      JOIN rooms r ON r.room_type_id = rt.id
      WHERE r.is_active = TRUE
      GROUP BY
        rt.id,
        rt.name,
        rt.description,
        rt.capacity,
        rt.price_per_night
      ORDER BY rt.id
    `);

    const rooms = result.rows.map((room) => ({
      ...room,
      price: Number(room.price),
      image: roomImages[room.name] || ""
    }));

    res.json(rooms);
  } catch (error) {
    console.error("Room API error:", error.message);

    res.status(500).json({
      success: false,
      message: "Odalar veritabanından alınamadı."
    });
  }
});

// 4. PostgreSQL bağlantı kontrolü
app.get("/api/db-health", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT NOW() AS server_time"
    );

    res.json({
      success: true,
      message: "PostgreSQL bağlantısı başarılı!",
      serverTime: result.rows[0].server_time
    });
  } catch (error) {
    console.error("Database error:", error.message);

    res.status(500).json({
      success: false,
      message: "PostgreSQL bağlantısı başarısız."
    });
  }
});

// 5. Tarih doğrulama fonksiyonu
// 6. Yeni rezervasyon oluşturma
app.post("/api/reservations", async (req, res) => {
  const {
    guestName,
    email,
    phone,
    roomTypeId,
    checkIn,
    checkOut,
    guests,
    selectedExtras = [],
    accountAfterBooking = false
  } = req.body || {};

  // Misafir ve oda bilgilerini doğrula
  const typeId = Number(roomTypeId);

  if (
    typeof guestName !== "string" ||
    guestName.trim().length < 2 || guestName.trim().length > 100 ||
    typeof email !== "string" || email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    (phone !== undefined && (typeof phone !== "string" || phone.trim().length > 30)) ||
    !Number.isSafeInteger(typeId) ||
    typeId <= 0 || typeId > 2147483647 ||
    !validGuestCount(guests)
  ) {
    return res.status(400).json({
      success: false,
      message: "Geçerli misafir ve oda bilgileri giriniz."
    });
  }

  // Gecmis tarih veya 365 geceden uzun konaklama kabul edilmez.
  const stay = validateStay(checkIn, checkOut);
  if (!stay) {
    return res.status(400).json({
      success: false,
      message: "Gecerli gelecek tarihleri ve 1-365 gece arasi konaklama giriniz."
    });
  }
  const nights = stay.nights;
  if (quoteExtras(selectedExtras, Number(guests), nights, 0) === null) {
    return res.status(400).json({success:false, message:"Geçersiz ek hizmet seçimi."});
  }

  let client;

  try {
    client = await pool.connect();

    // İşlemi başlat
    await client.query("BEGIN");

    // Uygun fiziksel odayı bul
    const available = await client.query(
      `
      SELECT
        r.id,
        r.room_number,
        t.price_per_night
      FROM rooms r
      JOIN room_types t
        ON t.id = r.room_type_id
      WHERE r.room_type_id = $1
        AND t.capacity >= $4
        AND r.is_active = TRUE
        AND NOT EXISTS (
          SELECT 1
          FROM reservations b
          WHERE b.room_id = r.id
            AND b.status <> 'cancelled'
            AND b.check_in < $3::date
            AND b.check_out > $2::date
        )
      ORDER BY r.id
      LIMIT 1
      FOR UPDATE OF r SKIP LOCKED
      `,
      [typeId, checkIn, checkOut, Number(guests)]
    );

    if (available.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "Seçilen tarihlerde uygun oda bulunamadı."
      });
    }

    const room = available.rows[0];

    // Misafiri veritabanına ekle
    const guest = await client.query(
      `
      INSERT INTO guests
        (full_name, email, phone)
      VALUES ($1, $2, $3)
      RETURNING id
      `,
      [
        guestName.trim(),
        email.trim(),
        typeof phone === "string"
          ? phone.trim() || null
          : null
      ]
    );

    // Toplam fiyatı hesapla
    const priced = quoteExtras(selectedExtras, Number(guests), nights, room.price_per_night);
    const totalPrice = priced.total;

    // Rezervasyonu oluştur
    const booking = await client.query(
      `
      INSERT INTO reservations
        (
          guest_id,
          room_id,
          check_in,
          check_out,
          total_price,
          status
        )
      VALUES ($1, $2, $3, $4, $5, 'pending')
      RETURNING id, status
      `,
      [
        guest.rows[0].id,
        room.id,
        checkIn,
        checkOut,
        totalPrice
      ]
    );

    await client.query(
  `INSERT INTO reservation_extras
   (reservation_id, items, room_total, extras_total)
   VALUES ($1, $2::jsonb, $3, $4)`,
  [
    booking.rows[0].id,
    JSON.stringify(priced.lines),
    priced.roomTotal,
    priced.extrasTotal
  ]
);

// 1. Rezervasyonu PostgreSQL'e kaydet
await client.query("COMMIT");

// 2. Otomatik test e-postasını gönder
// E-posta hatası rezervasyonu etkilemez.
(accountAfterBooking === true ? sendActivationEmail : sendBookingInvitation)({
  reservationId: booking.rows[0].id,
  email: email.trim(),
  guestName: guestName.trim()
}).catch((err) => {
  console.error("Automatic reservation email error:", err.message);
});

// 3. Admin paneline bildirim gönder
try {
  emitToAdmins("reservation:created", {
    reservationId: booking.rows[0].id,
    status: booking.rows[0].status
  });
} catch (notificationError) {
  console.error(
    "Realtime notification error:",
    notificationError.message
  );
}
    res.status(201).json({
      success: true,
      message: "Rezervasyon başarıyla oluşturuldu!",
      reservationId: booking.rows[0].id,
      roomNumber: room.room_number,
      nights,
      totalPrice,
      roomTotal: priced.roomTotal,
      extrasTotal: priced.extrasTotal,
      extras: priced.lines,
      status: booking.rows[0].status
    });

  } catch (error) {
    if (client) {
      try { await client.query("ROLLBACK"); } catch (_) { /* connection may be closed */ }
    }

    console.error("Reservation error:", error.message);

    // PostgreSQL exclusion constraint prevents concurrent double bookings.
    if (error.code === "23P01") {
      return res.status(409).json({ success: false, message: "Oda az once rezerve edildi. Lutfen yeniden arama yapiniz." });
    }
    res.status(500).json({
      success: false,
      message: "Rezervasyon sırasında hata oluştu."
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});


 // Tarihe gore musait oda sorgulama
app.get("/api/availability", async (req, res) => {
  const { checkIn, checkOut, guests } = req.query;

  const guestCount = Number(guests);

  if (!validateStay(checkIn, checkOut) || !validGuestCount(guests)) {
    return res.status(400).json({
      success: false,
      message: "Geçerli tarih ve misafir sayısı giriniz."
    });
  }

  try {
    const result = await pool.query(
      `
      SELECT
        rt.id,
        rt.name,
        rt.description,
        rt.capacity,
        rt.price_per_night AS price,
        (
          SELECT COUNT(*)::int
          FROM rooms r
          WHERE r.room_type_id = rt.id
            AND r.is_active = TRUE
            AND NOT EXISTS (
              SELECT 1
              FROM reservations b
              WHERE b.room_id = r.id
                AND b.status IN ('pending', 'confirmed')
                AND b.check_in < $2::date
                AND b.check_out > $1::date
            )
        ) AS available_count
      FROM room_types rt
      WHERE rt.capacity >= $3
      ORDER BY rt.id
      `,
      [checkIn, checkOut, guestCount]
    );

    // Eski ekranlar bozulmasin: sadece includeUnavailable=1 isteyen yeni ekranda dolu tipleri goster.
    const includeUnavailable = req.query.includeUnavailable === "1";
    const availableRooms = result.rows
      .filter((room) => includeUnavailable || room.available_count > 0)
      .map((room) => ({
        ...room,
        price: Number(room.price),
        image: roomImages[room.name] || ""
      }));

    res.json(availableRooms);
  } catch (error) {
    console.error("Availability error:", error.message);

    res.status(500).json({
      success: false,
      message: "Müsait odalar sorgulanamadı."
    });
  }
});

// 7. Sunucuyu başlat
httpServer.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
