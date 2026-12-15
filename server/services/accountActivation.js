"use strict";

const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const { randomBytes, createHash } = require("node:crypto");
const { rateLimit } = require("express-rate-limit");
const pool = require("../db");

const router = express.Router();
router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: "draft-7", legacyHeaders: false,
  message: { success: false, message: "Çok fazla deneme. Daha sonra tekrar deneyin." } }));

const normalize = (value) => String(value || "").trim().toLowerCase();
const hash = (token) => createHash("sha256").update(token).digest("hex");
const isLocal = () => process.env.NODE_ENV !== "production";
const validSecret = () => typeof process.env.JWT_SECRET === "string" && process.env.JWT_SECRET.length >= 32;

async function sendActivationEmail({ reservationId, email, guestName }) {
  if (!isLocal()) return;
  if (!Number.isSafeInteger(reservationId) || reservationId <= 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalize(email))) {
    throw new Error("Geçersiz davet verisi.");
  }
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hash(rawToken);
  // Reservation was already committed: invitation failures never roll it back.
  const updated = await pool.query(
    `INSERT INTO booking_account_invitations (reservation_id, token_hash, expires_at)
     SELECT b.id, $2, NOW() + INTERVAL '24 hours'
     FROM reservations b JOIN guests g ON g.id = b.guest_id
     WHERE b.id = $1 AND b.user_id IS NULL AND LOWER(TRIM(g.email)) = $3
     ON CONFLICT (reservation_id) DO UPDATE SET token_hash = EXCLUDED.token_hash,
       expires_at = EXCLUDED.expires_at, consumed_at = NULL, attempts = 0, created_at = NOW()
     RETURNING id`, [reservationId, tokenHash, normalize(email)]);
  if (!updated.rowCount) return;

  const testAccount = await nodemailer.createTestAccount();
  const transporter = nodemailer.createTransport({ host: testAccount.smtp.host, port: testAccount.smtp.port,
    secure: testAccount.smtp.secure, auth: { user: testAccount.user, pass: testAccount.pass },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 });
  const url = `http://localhost:5173/?activate=${encodeURIComponent(rawToken)}`;
  const info = await transporter.sendMail({
    from: '"NOVA STAY Test" <noreply@novastay.example>', to: normalize(email),
    subject: `NOVA STAY · #${reservationId} hesabınızı etkinleştirin`,
    text: `Merhaba ${guestName || "Misafirimiz"},\n\nRezervasyon #${reservationId} kaydedildi.\nHesabınızı etkinleştirmek ya da mevcut hesabınıza rezervasyonu eklemek için bu bağlantıyı açın:\n${url}\n\nBağlantı 24 saat geçerlidir. Üyelik ve hesap bağlama için şifre doğrulaması yapılır.\n\nBu e-posta yalnızca Ethereal test ortamındadır.`,
  });
  console.log(`[NOVA STAY] #${reservationId} hesap etkinleştirme e-postası: ${nodemailer.getTestMessageUrl(info)}`);
}

async function lookupInvitation(client, rawToken, forUpdate = false) {
  if (typeof rawToken !== "string" || !/^[a-f0-9]{64}$/.test(rawToken)) return null;
  const result = await client.query(
    `SELECT i.id, i.reservation_id, i.expires_at, i.consumed_at, i.attempts,
            b.user_id, LOWER(TRIM(g.email)) AS email, g.full_name
     FROM booking_account_invitations i
     JOIN reservations b ON b.id = i.reservation_id
     JOIN guests g ON g.id = b.guest_id
     WHERE i.token_hash = $1 ${forUpdate ? "FOR UPDATE OF i" : ""}`,
    [hash(rawToken)]);
  const invite = result.rows[0];
  if (!invite || invite.consumed_at || invite.attempts >= 5 || invite.user_id !== null ||
      new Date(invite.expires_at).getTime() <= Date.now()) return null;
  return invite;
}

router.get("/inspect/:token", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!isLocal()) return res.status(503).json({ success: false, message: "Test üyelik akışı kapalı." });
  try {
    const invitation = await lookupInvitation(pool, req.params.token);
    if (!invitation) return res.status(400).json({ success: false, message: "Bağlantı geçersiz veya süresi dolmuş." });
    const account = await pool.query("SELECT id FROM users WHERE LOWER(TRIM(email)) = $1 LIMIT 1", [invitation.email]);
    return res.json({ success: true, reservationId: invitation.reservation_id,
      existingAccount: account.rowCount > 0, guestName: invitation.full_name });
  } catch (err) {
    console.error("Activation inspect error:", err.message);
    return res.status(500).json({ success: false, message: "Bağlantı kontrol edilemedi." });
  }
});

router.post("/complete", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!isLocal()) return res.status(503).json({ success: false, message: "Test üyelik akışı kapalı." });
  const { token, password } = req.body || {};
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) ||
      typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72 || !validSecret()) {
    return res.status(400).json({ success: false, message: "Geçersiz bağlantı veya şifre (en az 8 karakter)." });
  }
  const client = await pool.connect().catch(() => null);
  if (!client) return res.status(503).json({ success: false, message: "Veritabanına ulaşılamıyor." });
  let open = false;
  try {
    await client.query("BEGIN"); open = true;
    const invite = await lookupInvitation(client, token, true);
    if (!invite) {
      await client.query("ROLLBACK"); open = false;
      return res.status(400).json({ success: false, message: "Bağlantı geçersiz veya kullanılmış." });
    }
    // Serialize account creation for the same normalized email.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [invite.email]);
    const existing = await client.query("SELECT id, full_name, email, role, password_hash FROM users WHERE LOWER(TRIM(email)) = $1 LIMIT 1", [invite.email]);
    let user;
    if (existing.rowCount) {
      user = existing.rows[0];
      if (!(await bcrypt.compare(password, user.password_hash))) {
        await client.query("UPDATE booking_account_invitations SET attempts = LEAST(attempts + 1, 5) WHERE id = $1", [invite.id]);
        await client.query("COMMIT"); open = false;
        return res.status(401).json({ success: false, message: "Hesap şifresi hatalı." });
      }
    } else {
      const passwordHash = await bcrypt.hash(password, 12);
      const created = await client.query(
        `INSERT INTO users(full_name, email, password_hash, role)
         VALUES ($1, $2, $3, 'user') RETURNING id, full_name, email, role`,
        [invite.full_name, invite.email, passwordHash]);
      user = created.rows[0];
    }
    const claimed = await client.query(
      "UPDATE reservations SET user_id = $1 WHERE id = $2 AND user_id IS NULL RETURNING id",
      [user.id, invite.reservation_id]);
    if (!claimed.rowCount) throw new Error("Rezervasyon başka bir kullanıcıya bağlanmış.");
    await client.query("UPDATE booking_account_invitations SET consumed_at = NOW() WHERE id = $1", [invite.id]);
    await client.query("COMMIT"); open = false;
    const jwtToken = jwt.sign({}, process.env.JWT_SECRET, { algorithm: "HS256", subject: String(user.id),
      issuer: "nova-stay", audience: "nova-stay-users", expiresIn: "2h" });
    return res.json({ success: true, token: jwtToken, user: {
      id: user.id, fullName: user.full_name, email: user.email, role: user.role
    }, reservationId: invite.reservation_id });
  } catch (err) {
    if (open) await client.query("ROLLBACK").catch(() => {});
    console.error("Activation completion error:", err.message);
    return res.status(500).json({ success: false, message: "Hesap etkinleştirilemedi." });
  } finally { client.release(); }
});

module.exports = { router, sendActivationEmail };
