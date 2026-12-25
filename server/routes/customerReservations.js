// NOVA STAY - Musteriye ait rezervasyonlar (23. gelistirme)
// Kullanici kimligi JWT'den alinir; istemcinin yolladigi userId ASLA kullanilmaz.
const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");
const { emitToAdmins } = require("../realtime");
const { notifyReservation } = require("../services/reservationNotices");

const router = express.Router();
router.use(requireAuth);

const { validGuestCount, validateStay } = require("../lib/bookingValidation");
const { quoteExtras } = require("../lib/bookingExtras");

// GET /api/customer/reservations - sadece oturum acan musteriye ait kayitlar
router.get("/reservations", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.id, to_char(b.check_in, 'YYYY-MM-DD') AS check_in,
              to_char(b.check_out, 'YYYY-MM-DD') AS check_out, b.total_price, b.status, b.created_at,
              r.room_number, rt.name AS room_type,
               COALESCE(re.items, '[]'::jsonb) AS extras,
               COALESCE(re.extras_total, 0) AS extras_total,
ci.status AS checkin_status,
to_char(ci.arrival_time, 'HH24:MI') AS arrival_time
       FROM reservations b
       JOIN rooms r ON r.id = b.room_id
       JOIN room_types rt ON rt.id = r.room_type_id
       LEFT JOIN reservation_extras re ON re.reservation_id = b.id
       LEFT JOIN reservation_checkins ci ON ci.reservation_id = b.id
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC, b.id DESC`,
      [req.auth.userId]
    );
    return res.status(200).json({
      success: true,
      reservations: result.rows.map((row) => ({
        id: row.id,
        roomNumber: row.room_number,
        roomType: row.room_type,
        checkIn: row.check_in,
        checkOut: row.check_out,
        totalPrice: Number(row.total_price),
        extrasTotal: Number(row.extras_total),
        extras: row.extras,
        status: row.status,
        checkinStatus: row.checkin_status,
        arrivalTime: row.arrival_time,
        createdAt: row.created_at
      }))
    });
  } catch (error) {
    console.error("Customer reservations list error:", error.message);
    return res.status(500).json({ success: false, message: "Rezervasyonlar alinamadi." });
  }
});

// POST /api/customer/reservations - JWT ile yeni rezervasyon, user_id baglantili
// Mevcut POST /api/reservations misafir (uye olmadan) rezervasyonlari icin kalir.
router.post("/reservations", async (req, res) => {
  const { roomTypeId, checkIn, checkOut, phone, guests, selectedExtras = [] } = req.body || {};
  const typeId = Number(roomTypeId);
  const guestCount = Number(guests);
  const phoneText = typeof phone === "string" ? phone.trim() : "";

  if (!Number.isSafeInteger(typeId) || typeId <= 0 || typeId > 2147483647 ||
      !validGuestCount(guests) ||
      !validateStay(checkIn, checkOut) ||
      (phone !== undefined && typeof phone !== "string") || phoneText.length > 30) {
    return res.status(400).json({ success: false, message: "Gecerli oda, tarih ve telefon bilgileri giriniz." });
  }

  const nights = validateStay(checkIn, checkOut).nights;
  if (quoteExtras(selectedExtras, guestCount, nights, 0) === null) {
    return res.status(400).json({success:false, message:"GeÃ§ersiz ek hizmet seÃ§imi."});
  }

  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");

    // Misafir adi ve e-posta istemciden DEGIL, dogrulanmis hesaptan gelir.
    const account = await client.query(
      "SELECT id, full_name, email FROM users WHERE id = $1",
      [req.auth.userId]
    );
    if (account.rowCount !== 1) {
      await client.query("ROLLBACK");
      return res.status(401).json({ success: false, message: "Kullanici oturumu bulunamadi." });
    }

    // Fiziksel oda satirini kilitle: ayni anda gelen rezervasyonlari cakistirma.
    const available = await client.query(
      `SELECT r.id, r.room_number, rt.price_per_night
       FROM rooms r
       JOIN room_types rt ON rt.id = r.room_type_id
       WHERE r.room_type_id = $1 AND rt.capacity >= $4 AND r.is_active = TRUE
         AND NOT EXISTS (
           SELECT 1 FROM reservations b
           WHERE b.room_id = r.id AND b.status IN ('pending', 'confirmed')
             AND b.check_in < $3::date AND b.check_out > $2::date
         )
       ORDER BY r.id
       LIMIT 1 FOR UPDATE OF r SKIP LOCKED`,
      [typeId, checkIn, checkOut, guestCount]
    );
    if (available.rowCount !== 1) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, message: "Secilen tarihlerde bu oda tipi dolu." });
    }

    const room = available.rows[0];
    const person = account.rows[0];
    const guest = await client.query(
      `INSERT INTO guests (full_name, email, phone)
       VALUES ($1, $2, $3) RETURNING id`,
      [person.full_name, person.email, phoneText || null]
    );
    const priced = quoteExtras(selectedExtras, guestCount, nights, room.price_per_night);
    const totalPrice = priced.total;
    const booking = await client.query(
      `INSERT INTO reservations (guest_id, room_id, check_in, check_out, total_price, status, user_id)
       VALUES ($1, $2, $3::date, $4::date, $5, 'pending', $6)
       RETURNING id, status`,
      [guest.rows[0].id, room.id, checkIn, checkOut, totalPrice, req.auth.userId]
    );
    await client.query(
      `INSERT INTO reservation_extras (reservation_id, items, room_total, extras_total) VALUES ($1, $2::jsonb, $3, $4)`,
      [booking.rows[0].id, JSON.stringify(priced.lines), priced.roomTotal, priced.extrasTotal]
    );
    await client.query("COMMIT");

    const reservationId = booking.rows[0].id;
    notifyReservation(reservationId, "pending");
    try {
      emitToAdmins("reservation:created", { reservationId, status: "pending" });
    } catch (notificationError) {
      console.error("Realtime notification error:", notificationError.message);
    }
    return res.status(201).json({
      success: true,
      message: "Rezervasyon basariyla olusturuldu.",
      reservationId,
      roomNumber: room.room_number,
      nights,
      totalPrice,
      roomTotal: priced.roomTotal,
      extrasTotal: priced.extrasTotal,
      extras: priced.lines,
      status: "pending"
    });
  } catch (error) {
    if (client) {
      try { await client.query("ROLLBACK"); } catch (_) { /* baÄŸlantÄ± kapanmÄ±ÅŸ olabilir */ }
    }
    console.error("Customer create reservation error:", error.message);
    if (error.code === "23P01") {
      return res.status(409).json({ success: false, message: "Oda az once rezerve edildi. Lutfen yeniden arama yapiniz." });
    }
    return res.status(500).json({ success: false, message: "Rezervasyon olusturulamadi." });
  } finally {
    if (client) client.release();
  }
});


// PATCH /api/customer/reservations/:id/cancel
// Sadece JWT sahibinin ileri tarihli aktif rezervasyonu iptal edilebilir.
router.patch("/reservations/:id/cancel", async (req, res) => {
  const reservationId = Number(req.params.id);
  if (!Number.isSafeInteger(reservationId) || reservationId <= 0 || reservationId > 2147483647) {
    return res.status(400).json({ success: false, message: "Gecersiz rezervasyon numarasi." });
  }

  try {
    // Tek SQL UPDATE ile yetki, durum ve tarih birlikte denetlenir.
    // Boylece iki ayni anda gelen iptal istegi sadece bir kez basarili olur.
    const updated = await pool.query(
      `UPDATE reservations
       SET status = 'cancelled'
       WHERE id = $1 AND user_id = $2
         AND status IN ('pending', 'confirmed')
         AND check_in > CURRENT_DATE
       RETURNING id, status`,
      [reservationId, req.auth.userId]
    );

    if (updated.rowCount === 1) {
      notifyReservation(reservationId, "cancelled");
      try {
        emitToAdmins("reservation:updated", { reservationId, status: "cancelled" });
      } catch (notificationError) {
        console.error("Realtime notification error:", notificationError.message);
      }
      return res.status(200).json({
        success: true,
        message: "Rezervasyonunuz iptal edildi.",
        reservation: { id: reservationId, status: "cancelled" }
      });
    }

    // Baska kullanicinin rezervasyonu bulunmus gibi bile gosterilmez.
    const owned = await pool.query(
      "SELECT status, check_in FROM reservations WHERE id = $1 AND user_id = $2",
      [reservationId, req.auth.userId]
    );
    if (owned.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Rezervasyon bulunamadi." });
    }
    return res.status(409).json({
      success: false,
      message: "Iptal edilemez: rezervasyon zaten iptal edilmis veya konaklama baslamis."
    });
  } catch (error) {
    console.error("Customer cancel reservation error:", error.message);
    return res.status(500).json({ success: false, message: "Rezervasyon iptal edilemedi." });
  }
});


router.post("/reservations/:id/checkin", async (req, res) => {
  const reservationId = Number(req.params.id);
  const arrivalTime = req.body?.arrivalTime;

  if (
    !Number.isSafeInteger(reservationId) ||
    reservationId <= 0 ||
    reservationId > 2147483647 ||
    typeof arrivalTime !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(arrivalTime)
  ) {
    return res.status(400).json({
      success: false,
      message: "Gecersiz rezervasyon veya varis saati."
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO reservation_checkins
         (reservation_id, arrival_time, status)
       SELECT id, $3::time, 'requested'
       FROM reservations
       WHERE id = $1
         AND user_id = $2
         AND status = 'confirmed'
         AND check_out > CURRENT_DATE
       ON CONFLICT (reservation_id)
       DO UPDATE SET
         arrival_time = EXCLUDED.arrival_time,
         requested_at = NOW()
       WHERE reservation_checkins.status = 'requested'
       RETURNING reservation_id, status,
         to_char(arrival_time, 'HH24:MI') AS arrival_time`,
      [reservationId, req.auth.userId, arrivalTime]
    );

    if (result.rowCount === 0) {
      return res.status(409).json({
        success: false,
        message: "Rezervasyon uygun degil veya giris tamamlanmis."
      });
    }

    try {
      emitToAdmins("checkin:requested", {
        reservationId,
        status: "requested"
      });
    } catch (notificationError) {
      console.error("Check-in notification error:", notificationError.message);
    }

    return res.json({
      success: true,
      message: "Dijital check-in talebiniz alindi.",
      checkin: result.rows[0]
    });
  } catch (error) {
    console.error("Digital check-in error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Check-in talebi olusturulamadi."
    });
  }
});
module.exports = router;
