// NOVA STAY - Musteriye ait rezervasyonlar (23. gelistirme)
// Kullanici kimligi JWT'den alinir; istemcinin yolladigi userId ASLA kullanilmaz.
const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");
const { emitToAdmins } = require("../realtime");

const router = express.Router();
router.use(requireAuth);

function validDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function localToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function nightsBetween(checkIn, checkOut) {
  const first = Date.parse(`${checkIn}T00:00:00Z`);
  const last = Date.parse(`${checkOut}T00:00:00Z`);
  return Math.round((last - first) / 86_400_000);
}

// GET /api/customer/reservations - sadece oturum acan musteriye ait kayitlar
router.get("/reservations", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.id, b.check_in, b.check_out, b.total_price, b.status, b.created_at,
              r.room_number, rt.name AS room_type
       FROM reservations b
       JOIN rooms r ON r.id = b.room_id
       JOIN room_types rt ON rt.id = r.room_type_id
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
        status: row.status,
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
  const { roomTypeId, checkIn, checkOut, phone, guests } = req.body || {};
  const typeId = Number(roomTypeId);
  const guestCount = Number(guests);
  const phoneText = typeof phone === "string" ? phone.trim() : "";

  if (!Number.isSafeInteger(typeId) || typeId <= 0 ||
      !Number.isSafeInteger(guestCount) || guestCount < 1 || guestCount > 20 ||
      !validDate(checkIn) || !validDate(checkOut) ||
      checkIn < localToday() || checkOut <= checkIn ||
      (phone !== undefined && typeof phone !== "string") || phoneText.length > 30) {
    return res.status(400).json({ success: false, message: "Gecerli oda, tarih ve telefon bilgileri giriniz." });
  }

  const nights = nightsBetween(checkIn, checkOut);
  if (nights <= 0 || nights > 365) {
    return res.status(400).json({ success: false, message: "Konaklama suresi 1-365 gece olmalidir." });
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
    const totalPrice = Number(room.price_per_night) * nights;
    const booking = await client.query(
      `INSERT INTO reservations (guest_id, room_id, check_in, check_out, total_price, status, user_id)
       VALUES ($1, $2, $3::date, $4::date, $5, 'pending', $6)
       RETURNING id, status`,
      [guest.rows[0].id, room.id, checkIn, checkOut, totalPrice, req.auth.userId]
    );
    await client.query("COMMIT");

    const reservationId = booking.rows[0].id;
    emitToAdmins("reservation:created", { reservationId, status: "pending" });
    return res.status(201).json({
      success: true,
      message: "Rezervasyon basariyla olusturuldu.",
      reservationId,
      roomNumber: room.room_number,
      nights,
      totalPrice,
      status: "pending"
    });
  } catch (error) {
    if (client) {
      try { await client.query("ROLLBACK"); } catch (_) { /* bağlantı kapanmış olabilir */ }
    }
    console.error("Customer create reservation error:", error.message);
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
      emitToAdmins("reservation:updated", { reservationId, status: "cancelled" });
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

module.exports = router;
