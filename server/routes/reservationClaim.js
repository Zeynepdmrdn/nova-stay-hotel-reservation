
"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const nodemailer = require("nodemailer");
const {
  createHmac,
  randomInt,
  timingSafeEqual
} = require("node:crypto");

const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

router.use(requireAuth);

router.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Çok fazla istek. Bir süre sonra yeniden deneyin."
    }
  })
);

// Ethereal yalnızca yerel geliştirme ortamında kullanılabilir.
const TEST_ONLY = process.env.NODE_ENV !== "production";

const INVALID =
  "Rezervasyon bulunamadı veya bu hesapla eşleştirilemiyor.";

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function validId(value) {
  const id = Number(value);

  return (
    Number.isSafeInteger(id) &&
    id > 0 &&
    id <= 2147483647
  );
}

function codeHash(reservationId, userId, code) {
  const secret = process.env.JWT_SECRET;

  if (
    typeof secret !== "string" ||
    secret.length < 32
  ) {
    throw new Error("JWT_SECRET yapılandırması eksik.");
  }

  return createHmac("sha256", secret)
    .update(`${reservationId}:${userId}:${code}`)
    .digest("hex");
}

// Rezervasyonun e-postası ile giriş yapılan hesabın
// e-postasını karşılaştırır.
async function accountAndBooking(client, reservationId, userId) {
  const account = await client.query(
    "SELECT email FROM users WHERE id = $1",
    [userId]
  );

  const booking = await client.query(
    `SELECT
       b.id,
       b.user_id,
       g.email AS guest_email
     FROM reservations b
     JOIN guests g ON g.id = b.guest_id
     WHERE b.id = $1
     FOR UPDATE OF b`,
    [reservationId]
  );

  if (
    account.rowCount !== 1 ||
    booking.rowCount !== 1
  ) {
    return null;
  }

  const row = booking.rows[0];

  if (
    normalizeEmail(account.rows[0].email) !==
    normalizeEmail(row.guest_email)
  ) {
    return null;
  }

  return row;
}

// ==========================================
// POST /api/customer/reservation-claims/request
// ==========================================

router.post("/reservation-claims/request", async (req, res) => {
  if (!TEST_ONLY) {
    return res.status(503).json({
      success: false,
      message: "Test e-posta sistemi üretim ortamında kapalı."
    });
  }

  if (!validId(req.body?.reservationId)) {
    return res.status(400).json({
      success: false,
      message: "Geçerli bir rezervasyon numarası girin."
    });
  }

  const reservationId = Number(req.body.reservationId);
  const userId = req.auth.userId;

  const client = await pool.connect().catch(() => null);

  if (!client) {
    return res.status(503).json({
      success: false,
      message: "Veritabanına erişilemiyor."
    });
  }

  let inTransaction = false;

  try {
    await client.query("BEGIN");
    inTransaction = true;

    const booking = await accountAndBooking(
      client,
      reservationId,
      userId
    );

    if (!booking) {
      await client.query("ROLLBACK");
      inTransaction = false;

      return res.status(404).json({
        success: false,
        message: INVALID
      });
    }

    if (booking.user_id !== null) {
      await client.query("ROLLBACK");
      inTransaction = false;

      return res.status(409).json({
        success: false,
        message: "Bu rezervasyon zaten bir hesaba bağlı."
      });
    }

    const previous = await client.query(
      `SELECT created_at
       FROM reservation_claim_codes
       WHERE reservation_id = $1
         AND user_id = $2
       FOR UPDATE`,
      [reservationId, userId]
    );

    if (
      previous.rowCount &&
      Date.now() -
        new Date(previous.rows[0].created_at).getTime() <
        60_000
    ) {
      await client.query("ROLLBACK");
      inTransaction = false;

      return res.status(429).json({
        success: false,
        message: "Yeni kod için en az 60 saniye bekleyin."
      });
    }

    const code = String(randomInt(100000, 1000000));

    const hash = codeHash(
      reservationId,
      userId,
      code
    );

    await client.query(
      `INSERT INTO reservation_claim_codes
         (
           reservation_id,
           user_id,
           code_hash,
           expires_at,
           attempts,
           consumed_at
         )
       VALUES (
         $1,
         $2,
         $3,
         NOW() + INTERVAL '10 minutes',
         0,
         NULL
       )
       ON CONFLICT (reservation_id, user_id)
       DO UPDATE SET
         code_hash = EXCLUDED.code_hash,
         expires_at = EXCLUDED.expires_at,
         attempts = 0,
         consumed_at = NULL,
         created_at = NOW()`,
      [reservationId, userId, hash]
    );

    // Test e-postası Ethereal'a gider.
    // Gerçek Gmail adresine teslim edilmez.
    const testAccount =
      await nodemailer.createTestAccount();

    const transporter =
      nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
      });

    const info = await transporter.sendMail({
      from: '"NOVA STAY Test" <noreply@novastay.example>',
      to: booking.guest_email,
      subject:
        `NOVA STAY - #${reservationId} doğrulaması (TEST)`,
      text:
        `Rezervasyon #${reservationId} için ` +
        `doğrulama kodunuz: ${code}\n` +
        `Kod 10 dakika geçerlidir.\n` +
        `Bu bir test e-postasıdır.`
    });

    await client.query("COMMIT");
    inTransaction = false;

    console.log(
      `[NOVA STAY TEST] #${reservationId} önizleme: ` +
        nodemailer.getTestMessageUrl(info)
    );

    return res.status(200).json({
      success: true,
      message:
        "Test e-postası oluşturuldu. " +
        "Önizleme bağlantısı backend terminalinde."
    });
  } catch (err) {
    if (inTransaction) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error(
      "Reservation claim request error:",
      err.message
    );

    return res.status(500).json({
      success: false,
      message: "Doğrulama kodu oluşturulamadı."
    });
  } finally {
    client.release();
  }
});

// ==========================================
// POST /api/customer/reservation-claims/verify
// ==========================================

router.post("/reservation-claims/verify", async (req, res) => {
  if (!TEST_ONLY) {
    return res.status(503).json({
      success: false,
      message: "Test e-posta sistemi üretim ortamında kapalı."
    });
  }

  const reservationId = Number(req.body?.reservationId);
  const userId = req.auth.userId;
  const code = req.body?.code;

  if (
    !validId(req.body?.reservationId) ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code)
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Rezervasyon numarası ve 6 haneli kod gerekli."
    });
  }

  const client = await pool.connect().catch(() => null);

  if (!client) {
    return res.status(503).json({
      success: false,
      message: "Veritabanına erişilemiyor."
    });
  }

  let inTransaction = false;

  try {
    await client.query("BEGIN");
    inTransaction = true;

    const booking = await accountAndBooking(
      client,
      reservationId,
      userId
    );

    if (!booking || booking.user_id !== null) {
      await client.query("ROLLBACK");
      inTransaction = false;

      return res.status(404).json({
        success: false,
        message: INVALID
      });
    }

    const result = await client.query(
      `SELECT
         id,
         code_hash,
         expires_at,
         attempts,
         consumed_at
       FROM reservation_claim_codes
       WHERE reservation_id = $1
         AND user_id = $2
       FOR UPDATE`,
      [reservationId, userId]
    );

    if (!result.rowCount) {
      await client.query("ROLLBACK");
      inTransaction = false;

      return res.status(400).json({
        success: false,
        message: "Önce doğrulama kodu isteyin."
      });
    }

    const claim = result.rows[0];

    if (
      claim.consumed_at ||
      claim.attempts >= 5 ||
      new Date(claim.expires_at).getTime() <= Date.now()
    ) {
      await client.query("ROLLBACK");
      inTransaction = false;

      return res.status(400).json({
        success: false,
        message:
          "Kod süresi dolmuş veya deneme hakkı bitmiş. " +
          "Yeni kod isteyin."
      });
    }

    const expected = Buffer.from(
      claim.code_hash.trim(),
      "hex"
    );

    const supplied = Buffer.from(
      codeHash(reservationId, userId, code),
      "hex"
    );

    const valid =
      expected.length === supplied.length &&
      timingSafeEqual(expected, supplied);

    if (!valid) {
      await client.query(
        `UPDATE reservation_claim_codes
         SET attempts = attempts + 1
         WHERE id = $1`,
        [claim.id]
      );

      await client.query("COMMIT");
      inTransaction = false;

      return res.status(400).json({
        success: false,
        message: "Kod yanlış. Tekrar deneyin."
      });
    }

    const updated = await client.query(
      `UPDATE reservations
       SET user_id = $1
       WHERE id = $2
         AND user_id IS NULL
       RETURNING id`,
      [userId, reservationId]
    );

    if (updated.rowCount !== 1) {
      throw new Error(
        "Rezervasyon bağlantısı aynı anda değiştirildi."
      );
    }

    await client.query(
      `UPDATE reservation_claim_codes
       SET consumed_at = NOW()
       WHERE id = $1`,
      [claim.id]
    );

    await client.query("COMMIT");
    inTransaction = false;

    return res.status(200).json({
      success: true,
      message: "Rezervasyon hesabınıza eklendi.",
      reservationId
    });
  } catch (err) {
    if (inTransaction) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error(
      "Reservation claim verify error:",
      err.message
    );

    return res.status(500).json({
      success: false,
      message: "Doğrulama tamamlanamadı."
    });
  } finally {
    client.release();
  }
});

module.exports = router;
