
"use strict";

const express = require("express");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

router.use(requireAuth);

router.post("/claim-from-link", async (req, res) => {
  res.set("Cache-Control", "no-store");

  // Ethereal gerçek posta kutusu sahipliğini kanıtlamaz.
  if (process.env.NODE_ENV === "production") {
    return res.status(503).json({
      success: false,
      message: "Test bağlantısıyla hesap bağlama kapalı."
    });
  }

  const token = req.body?.token;
  const secret = process.env.JWT_SECRET;

  if (
    typeof token !== "string" ||
    token.length > 4096 ||
    typeof secret !== "string" ||
    secret.length < 32
  ) {
    return res.status(400).json({
      success: false,
      message: "Doğrulama bağlantısı geçersiz."
    });
  }

  let payload;

  try {
    payload = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer: "nova-stay",
      audience: "nova-stay-guest-access"
    });
  } catch {
    return res.status(403).json({
      success: false,
      message: "Bağlantı geçersiz veya süresi dolmuş."
    });
  }

  const reservationId = payload.reservationId;
  const tokenEmail = String(payload.email || "")
    .trim()
    .toLowerCase();

  if (
    !Number.isSafeInteger(reservationId) ||
    reservationId <= 0 ||
    reservationId > 2147483647 ||
    !tokenEmail
  ) {
    return res.status(403).json({
      success: false,
      message: "Bağlantı bilgileri geçersiz."
    });
  }

  const client = await pool.connect().catch(() => null);

  if (!client) {
    return res.status(503).json({
      success: false,
      message: "Veritabanına ulaşılamıyor."
    });
  }

  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;

    const result = await client.query(
      `SELECT
         r.id,
         r.user_id,
         LOWER(TRIM(g.email)) AS guest_email,
         LOWER(TRIM(u.email)) AS account_email
       FROM reservations r
       JOIN guests g ON g.id = r.guest_id
       CROSS JOIN users u
       WHERE r.id = $1
         AND u.id = $2
       FOR UPDATE OF r`,
      [reservationId, req.auth.userId]
    );

    if (result.rowCount !== 1) {
      await client.query("ROLLBACK");
      transactionOpen = false;

      return res.status(404).json({
        success: false,
        message: "Rezervasyon veya kullanıcı bulunamadı."
      });
    }

    const booking = result.rows[0];

    if (
      booking.guest_email !== tokenEmail ||
      booking.account_email !== tokenEmail
    ) {
      await client.query("ROLLBACK");
      transactionOpen = false;

      return res.status(403).json({
        success: false,
        message: "Rezervasyon bu hesaba ait değil."
      });
    }

    if (booking.user_id !== null) {
      await client.query("ROLLBACK");
      transactionOpen = false;

      return res.status(409).json({
        success: false,
        message:
          Number(booking.user_id) === req.auth.userId
            ? "Rezervasyon zaten hesabınızda."
            : "Rezervasyon başka bir hesaba bağlı."
      });
    }

    const updated = await client.query(
      `UPDATE reservations
       SET user_id = $1
       WHERE id = $2
         AND user_id IS NULL
       RETURNING id`,
      [req.auth.userId, reservationId]
    );

    if (updated.rowCount !== 1) {
      throw new Error("Rezervasyon bağlanamadı.");
    }

    await client.query("COMMIT");
    transactionOpen = false;

    return res.json({
      success: true,
      reservationId,
      message: "Rezervasyon hesabınıza eklendi."
    });
  } catch (error) {
    if (transactionOpen) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error("Claim from link error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Rezervasyon hesabınıza eklenemedi."
    });
  } finally {
    client.release();
  }
});

module.exports = router;
