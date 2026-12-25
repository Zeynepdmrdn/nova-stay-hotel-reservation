
const express = require("express");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");
const requireRole = require("../middleware/requireRole");
const { emitToAdmins } = require("../realtime");
const { notifyReservation } = require("../services/reservationNotices");

const router = express.Router();

// Tum admin endpoint'leri JWT ve admin rolu gerektirir.
router.use(requireAuth, requireRole("admin"));

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
}

// GET /api/admin/reservations
router.get("/reservations", async (req, res) => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSize = 20;
  const status = req.query.status === undefined ? "all" : req.query.status;
  const rawSearch = req.query.search === undefined ? "" : req.query.search;

  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return res.status(400).json({
      success: false,
      message: "Sayfa numarasi gecersiz."
    });
  }

  if (!["all", "pending", "confirmed", "cancelled"].includes(status)) {
    return res.status(400).json({
      success: false,
      message: "Rezervasyon durumu gecersiz."
    });
  }

  if (typeof rawSearch !== "string" || rawSearch.trim().length > 100) {
    return res.status(400).json({
      success: false,
      message: "Arama metni en fazla 100 karakter olabilir."
    });
  }

  const search = rawSearch.trim() || null;
  const selectedStatus = status === "all" ? null : status;
  const offset = (page - 1) * pageSize;

  const idText = search?.startsWith("#") ? search.slice(1) : search;
  const idNumber = /^\d+$/.test(idText || "") ? Number(idText) : null;
  const searchId = validId(idNumber) ? idNumber : null;

  const filters = `
    FROM reservations b
    JOIN guests g ON g.id = b.guest_id
    JOIN rooms r ON r.id = b.room_id
    JOIN room_types rt ON rt.id = r.room_type_id
    LEFT JOIN reservation_extras re ON re.reservation_id = b.id
    LEFT JOIN reservation_checkins ci ON ci.reservation_id = b.id
    WHERE ($1::text IS NULL OR b.status = $1)
      AND (
        $2::text IS NULL
        OR strpos(lower(g.full_name), lower($2)) > 0
        OR strpos(lower(g.email), lower($2)) > 0
        OR ($3::int IS NOT NULL AND b.id = $3)
      )
  `;

  try {
    const params = [selectedStatus, search, searchId];

    const [list, counts] = await Promise.all([
      pool.query(
        `SELECT
           b.id,
           g.full_name AS guest_name,
           g.email AS guest_email,
           g.phone AS guest_phone,
           r.room_number,
           rt.name AS room_type,
           b.check_in,
           b.check_out,
           b.total_price,
           COALESCE(re.items, '[]'::jsonb) AS extras,
           COALESCE(re.extras_total, 0) AS extras_total,
           b.status,
           b.created_at,
           ci.status AS checkin_status
         ${filters}
         ORDER BY b.created_at DESC, b.id DESC
         LIMIT $4 OFFSET $5`,
        [...params, pageSize, offset]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total ${filters}`,
        params
      )
    ]);

    const total = counts.rows[0].total;

    return res.status(200).json({
      success: true,
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
      search: search || "",
      reservations: list.rows.map((row) => ({
        id: row.id,
        guestName: row.guest_name,
        guestEmail: row.guest_email,
        guestPhone: row.guest_phone,
        roomNumber: row.room_number,
        roomType: row.room_type,
        checkIn: row.check_in,
        checkOut: row.check_out,
        totalPrice: Number(row.total_price),
        extrasTotal: Number(row.extras_total),
        extras: row.extras,
        status: row.status,
        checkinStatus: row.checkin_status,
        createdAt: row.created_at
      }))
    });
  } catch (error) {
    console.error("Admin reservations error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Rezervasyon listesi alinamadi."
    });
  }
});

// GET /api/admin/summary
router.get("/summary", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
         COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
         COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled
       FROM reservations`
    );

    return res.status(200).json({
      success: true,
      ...result.rows[0]
    });
  } catch (error) {
    console.error("Admin summary error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Yonetici ozeti alinamadi."
    });
  }
});

// GET /api/admin/reservations/:id
router.get("/reservations/:id", async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Gecersiz rezervasyon numarasi."
    });
  }

  const id = Number(req.params.id);

  try {
    const result = await pool.query(
      `SELECT
         b.id,
         g.full_name AS guest_name,
         g.email AS guest_email,
         g.phone AS guest_phone,
         r.room_number,
         rt.name AS room_type,
         b.check_in,
         b.check_out,
         b.total_price,
         b.status,
         b.created_at,
         COALESCE(re.items, '[]'::jsonb) AS extras,
         COALESCE(re.extras_total, 0) AS extras_total,
         ci.status AS checkin_status,
         to_char(ci.arrival_time, 'HH24:MI') AS arrival_time,
         ci.checked_in_at,
         ci.checked_out_at
       FROM reservations b
       JOIN guests g ON g.id = b.guest_id
       JOIN rooms r ON r.id = b.room_id
       JOIN room_types rt ON rt.id = r.room_type_id
       LEFT JOIN reservation_extras re ON re.reservation_id = b.id
       LEFT JOIN reservation_checkins ci ON ci.reservation_id = b.id
       WHERE b.id = $1`,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Rezervasyon bulunamadi."
      });
    }

    const row = result.rows[0];

    return res.status(200).json({
      success: true,
      reservation: {
        id: row.id,
        guestName: row.guest_name,
        guestEmail: row.guest_email,
        guestPhone: row.guest_phone,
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
        checkedInAt: row.checked_in_at,
        checkedOutAt: row.checked_out_at,
        createdAt: row.created_at
      }
    });
  } catch (error) {
    console.error("Admin reservation detail error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Rezervasyon detayi alinamadi."
    });
  }
});

// PATCH /api/admin/reservations/:id/status
router.patch("/reservations/:id/status", async (req, res) => {
  if (
    !validId(req.params.id) ||
    !["confirmed", "cancelled"].includes(req.body?.status)
  ) {
    return res.status(400).json({
      success: false,
      message: "Gecersiz rezervasyon veya durum."
    });
  }

  const id = Number(req.params.id);
  const nextStatus = req.body.status;

  let client;
  let committed = false;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const found = await client.query(
      `SELECT id, status
       FROM reservations
       WHERE id = $1
       FOR UPDATE`,
      [id]
    );

    if (found.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Rezervasyon bulunamadi."
      });
    }

    const current = found.rows[0].status;

    if (current === "cancelled" && nextStatus === "confirmed") {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "Iptal edilen rezervasyon yeniden onaylanamaz."
      });
    }

    // Giris yapilmis veya tamamlanmis konaklama iptal edilemez.
    if (nextStatus === "cancelled") {
      const checkin = await client.query(
        `SELECT status
         FROM reservation_checkins
         WHERE reservation_id = $1`,
        [id]
      );

      if (["checked_in", "checked_out"].includes(checkin.rows[0]?.status)) {
        await client.query("ROLLBACK");

        return res.status(409).json({
          success: false,
          message: "Giris yapilmis bir konaklama iptal edilemez."
        });
      }
    }

    const updated = await client.query(
      `UPDATE reservations
       SET status = $2
       WHERE id = $1
       RETURNING id, status`,
      [id, nextStatus]
    );

    await client.query("COMMIT");
    committed = true;

    if (current !== nextStatus) {
      notifyReservation(id, nextStatus);
      try {
        emitToAdmins("reservation:updated", {
          reservationId: id,
          status: nextStatus
        });
      } catch (notificationError) {
        console.error("Reservation notification error:", notificationError.message);
      }
    }

    return res.status(200).json({
      success: true,
      reservation: updated.rows[0]
    });
  } catch (error) {
    if (client && !committed) {
      try {
        await client.query("ROLLBACK");
      } catch (_) {
        // Baglanti kapanmis olabilir.
      }
    }

    console.error("Admin reservation update error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Rezervasyon guncellenemedi."
    });
  } finally {
    if (client) client.release();
  }
});

// DELETE /api/admin/reservations/:id
router.delete("/reservations/:id", async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Gecersiz rezervasyon numarasi."
    });
  }

  const id = Number(req.params.id);

  try {
    const deleted = await pool.query(
      `DELETE FROM reservations
       WHERE id = $1 AND status = 'cancelled'
       RETURNING id`,
      [id]
    );

    if (deleted.rowCount === 1) {
      emitToAdmins("reservation:deleted", {
        reservationId: id
      });

      return res.status(204).end();
    }

    const found = await pool.query(
      "SELECT status FROM reservations WHERE id = $1",
      [id]
    );

    if (found.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Rezervasyon bulunamadi."
      });
    }

    return res.status(409).json({
      success: false,
      message: "Silmek icin rezervasyonu once iptal etmelisiniz."
    });
  } catch (error) {
    console.error("Admin reservation delete error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Rezervasyon silinemedi."
    });
  }
});

// PATCH /api/admin/reservations/:id/checkin
router.patch("/reservations/:id/checkin", async (req, res) => {
  if (
    !validId(req.params.id) ||
    !["checkin", "checkout"].includes(req.body?.action)
  ) {
    return res.status(400).json({
      success: false,
      message: "Gecersiz rezervasyon veya islem."
    });
  }

  const id = Number(req.params.id);
  const isCheckin = req.body.action === "checkin";

  const expected = isCheckin ? "approved" : "checked_in";
  const next = isCheckin ? "checked_in" : "checked_out";

  const timestampColumn = isCheckin
    ? "checked_in_at"
    : "checked_out_at";

  try {
    const result = await pool.query(
      `UPDATE reservation_checkins ci
       SET status = $2,
           ${timestampColumn} = NOW()
       FROM reservations b
       WHERE ci.reservation_id = $1
         AND b.id = ci.reservation_id
         AND b.status = 'confirmed'
         AND b.check_in <= CURRENT_DATE
         AND ci.status = $3
       RETURNING
         ci.reservation_id,
         ci.status,
         to_char(ci.arrival_time, 'HH24:MI') AS "arrivalTime",
         ci.checked_in_at AS "checkedInAt",
         ci.checked_out_at AS "checkedOutAt"`,
      [id, next, expected]
    );

    if (result.rowCount === 0) {
      return res.status(409).json({
        success: false,
        message: "Rezervasyon tarihi veya check-in durumu uygun degil."
      });
    }

    notifyReservation(id, next);
    try {
      emitToAdmins("checkin:updated", {
        reservationId: id,
        status: next
      });
    } catch (notificationError) {
      console.error("Check-in notification error:", notificationError.message);
    }

    return res.status(200).json({
      success: true,
      message: isCheckin
        ? "Misafir girisi onaylandi."
        : "Misafir cikisi tamamlandi.",
      checkin: result.rows[0]
    });
  } catch (error) {
    console.error("Admin check-in error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Check-in islemi tamamlanamadi."
    });
  }
});

// PATCH /api/admin/reservations/:id/checkin/approve
router.patch("/reservations/:id/checkin/approve", async (req, res) => {
  if (!validId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Gecersiz rezervasyon numarasi."
    });
  }

  const id = Number(req.params.id);

  try {
    const result = await pool.query(
      `UPDATE reservation_checkins ci
       SET status = 'approved'
       FROM reservations b
       WHERE ci.reservation_id = $1
         AND b.id = ci.reservation_id
         AND b.status = 'confirmed'
         AND ci.status = 'requested'
         AND b.check_out > CURRENT_DATE
       RETURNING
         ci.reservation_id,
         ci.status,
         to_char(ci.arrival_time, 'HH24:MI') AS "arrivalTime"`,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(409).json({
        success: false,
        message: "Talep bulunamadi veya onaylanmaya uygun degil."
      });
    }

    notifyReservation(id, "approved");
    try {
      emitToAdmins("checkin:updated", {
        reservationId: id,
        status: "approved"
      });
    } catch (notificationError) {
      console.error("Check-in approval notification error:", notificationError.message);
    }

    return res.status(200).json({
      success: true,
      message: "Dijital check-in talebi onaylandi.",
      checkin: {
        reservationId: result.rows[0].reservation_id,
        status: result.rows[0].status,
        arrivalTime: result.rows[0].arrivalTime
      }
    });
  } catch (error) {
    console.error("Check-in approval error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Check-in talebi onaylanamadi."
    });
  }
});

module.exports = router;
