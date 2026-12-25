"use strict";
// NOVA STAY 48 — existing booking rescheduling for authenticated owners only.
const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");
const { validateStay } = require("../lib/bookingValidation");
const { quoteExtras } = require("../lib/bookingExtras");
const { emitToAdmins } = require("../realtime");
const router = express.Router();
router.use(requireAuth);

function dateOnly(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === "string" ? value.slice(0, 10) : "";
}
function toMoney(number) { return Math.round(number * 100) / 100; }
function buildRepricedQuote(booking, checkIn, checkOut) {
  const oldIn = dateOnly(booking.check_in);
  const oldOut = dateOnly(booking.check_out);
  const oldNights = Math.round((Date.parse(oldOut + "T00:00:00Z") - Date.parse(oldIn + "T00:00:00Z")) / 86400000);
  const newStay = validateStay(checkIn, checkOut);
  if (!newStay || oldNights < 1) return null;

  const items = booking.items == null ? [] : booking.items;
  if (!Array.isArray(items) || items.some(item => !item || typeof item.id !== "string")) return null;
  const ids = items.map(item => item.id);
  const breakfast = items.find(item => item.id === "breakfast");
  let guests = 1; // Other extras do not vary with guest count.
  if (breakfast) {
    guests = Number(breakfast.quantity) / oldNights;
    if (!Number.isSafeInteger(guests) || guests < 1 || guests > Number(booking.capacity)) return null;
  }
  const priorRoomTotal = booking.room_total == null ? Number(booking.total_price) : Number(booking.room_total);
  if (!Number.isFinite(priorRoomTotal) || priorRoomTotal < 0) return null;
  const nightlyRate = priorRoomTotal / oldNights; // Preserve booked nightly rate.
  const quote = quoteExtras(ids, guests, newStay.nights, nightlyRate);
  if (!quote) return null;
  return { ...quote, roomTotal: toMoney(quote.roomTotal), oldNights, guests, ids };
}

const bookingSql = `
  SELECT b.id, b.room_id, to_char(b.check_in, 'YYYY-MM-DD') AS check_in,
         to_char(b.check_out, 'YYYY-MM-DD') AS check_out, b.total_price, b.status,
         r.room_type_id, rt.capacity,
         x.items, x.room_total
  FROM reservations b
  JOIN rooms r ON r.id = b.room_id
  JOIN room_types rt ON rt.id = r.room_type_id
  LEFT JOIN reservation_extras x ON x.reservation_id = b.id
  WHERE b.id = $1 AND b.user_id = $2`;

function badBooking(b) {
  if (!b) return { code: 404, message: "Rezervasyon bulunamadı." };
  if (!["pending", "confirmed"].includes(b.status)) return { code: 409, message: "Yalnızca aktif rezervasyonların tarihi değiştirilebilir." };
  const oldDate = dateOnly(b.check_in);
  const today = new Date().toISOString().slice(0, 10);
  if (oldDate <= today) return { code: 409, message: "Konaklaması başlayan veya geçmiş rezervasyon değiştirilemez." };
  return null;
}
function validId(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 2147483647;
}

// GET preview: /api/customer/reservations/14/reschedule-preview?checkIn=...&checkOut=...
// Preview is informative; PATCH must repeat all checks in a transaction.
router.get("/reservations/:id/reschedule-preview", async (req, res) => {
  if (!validId(req.params.id) || !validateStay(req.query.checkIn, req.query.checkOut)) {
    return res.status(400).json({ success: false, message: "Geçerli rezervasyon ve tarihler girin." });
  }
  try {
    const result = await pool.query(bookingSql, [Number(req.params.id), req.auth.userId]);
    const booking = result.rows[0];
    const error = badBooking(booking);
    if (error) return res.status(error.code).json({ success: false, message: error.message });
    const quote = buildRepricedQuote(booking, req.query.checkIn, req.query.checkOut);
    if (!quote) return res.status(409).json({ success: false, message: "Eski fiyat bilgileri doğrulanamadı. Resepsiyonla görüşün." });
    const free = await pool.query(
      `SELECT COUNT(*)::int AS count FROM rooms r WHERE r.room_type_id = $1 AND r.is_active = TRUE
       AND NOT EXISTS (SELECT 1 FROM reservations b WHERE b.room_id = r.id AND b.id <> $2
          AND b.status IN ('pending','confirmed') AND b.check_in < $4::date AND b.check_out > $3::date)`,
      [booking.room_type_id, booking.id, req.query.checkIn, req.query.checkOut]
    );
    return res.json({ success: true, available: free.rows[0].count > 0,
      availableCount: free.rows[0].count, totalPrice: quote.total,
      roomTotal: quote.roomTotal, extrasTotal: quote.extrasTotal, nights: validateStay(req.query.checkIn, req.query.checkOut).nights,
      message: "Önizleme bağlayıcı değildir; son müsaitlik yeniden doğrulanır." });
  } catch (error) {
    console.error("Reschedule preview error:", error.message);
    return res.status(500).json({ success: false, message: "Tarih önizlemesi alınamadı." });
  }
});

router.patch("/reservations/:id/reschedule", async (req, res) => {
  const { checkIn, checkOut } = req.body || {};
  if (!validId(req.params.id) || !validateStay(checkIn, checkOut)) {
    return res.status(400).json({ success: false, message: "Geçerli rezervasyon ve 1-365 gece arası gelecek tarihler girin." });
  }
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const existing = await client.query(bookingSql + " FOR UPDATE OF b", [Number(req.params.id), req.auth.userId]);
    const booking = existing.rows[0];
    const invalid = badBooking(booking);
    if (invalid) {
      await client.query("ROLLBACK");
      return res.status(invalid.code).json({ success: false, message: invalid.message });
    }
    const quote = buildRepricedQuote(booking, checkIn, checkOut);
    if (!quote) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, message: "Eski fiyat bilgileri doğrulanamadı." });
    }
    if (dateOnly(booking.check_in) === checkIn && dateOnly(booking.check_out) === checkOut) {
      await client.query("ROLLBACK");
      return res.status(400).json({ success: false, message: "Yeni tarihler eskisiyle aynı." });
    }
    // Existing physical room is preferred. Lock candidate to coordinate with normal bookings.
    const candidate = await client.query(
      `SELECT r.id, r.room_number FROM rooms r
       WHERE r.room_type_id = $1 AND r.is_active = TRUE
         AND NOT EXISTS (SELECT 1 FROM reservations other
           WHERE other.room_id = r.id AND other.id <> $2
             AND other.status IN ('pending','confirmed')
             AND other.check_in < $4::date AND other.check_out > $3::date)
       ORDER BY CASE WHEN r.id = $5 THEN 0 ELSE 1 END, r.id
       LIMIT 1 FOR UPDATE OF r SKIP LOCKED`,
      [booking.room_type_id, booking.id, checkIn, checkOut, booking.room_id]
    );
    if (candidate.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, message: "Yeni tarihlerde bu oda tipinde boş oda yok." });
    }
    await client.query(
      `UPDATE reservations SET room_id=$2, check_in=$3::date, check_out=$4::date, total_price=$5 WHERE id=$1`,
      [booking.id, candidate.rows[0].id, checkIn, checkOut, quote.total]
    );
    // Old bookings may not have an extras snapshot; create one for future changes.
    await client.query(
      `INSERT INTO reservation_extras (reservation_id, items, room_total, extras_total)
       VALUES ($1, $2::jsonb, $3, $4)
       ON CONFLICT (reservation_id) DO UPDATE SET items = EXCLUDED.items,
         room_total = EXCLUDED.room_total, extras_total = EXCLUDED.extras_total`,
      [booking.id, JSON.stringify(quote.lines), quote.roomTotal, quote.extrasTotal]
    );
    await client.query("COMMIT");
    try { emitToAdmins("reservation:updated", { reservationId: booking.id, status: booking.status }); }
    catch (e) { console.error("Reschedule notification error:", e.message); }
    return res.json({ success: true, reservationId: booking.id, checkIn, checkOut,
      roomNumber: candidate.rows[0].room_number, totalPrice: quote.total,
      roomTotal: quote.roomTotal, extrasTotal: quote.extrasTotal,
      message: "Rezervasyon tarihleri güncellendi." });
  } catch (error) {
    if (client) { try { await client.query("ROLLBACK"); } catch (_) {} }
    if (["23P01", "23505"].includes(error.code)) {
      return res.status(409).json({ success: false, message: "Bu oda az önce rezerve edildi. Başka tarih deneyin." });
    }
    console.error("Reschedule error:", error.message);
    return res.status(500).json({ success: false, message: "Rezervasyon güncellenemedi." });
  } finally {
    if (client) client.release();
  }
});
module.exports = router;
