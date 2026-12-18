
"use strict";

const nodemailer = require("nodemailer");
const jwt = require("jsonwebtoken");
const express = require("express");
const pool = require("../db");

const guestAccessRouter = express.Router();

const IS_TEST = process.env.NODE_ENV !== "production";

function getSecret() {
  const secret = process.env.JWT_SECRET;

  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("JWT_SECRET en az 32 karakter olmalı.");
  }

  return secret;
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]
  );
}

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("tr-TR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

// Rezervasyon tamamlandıktan sonra çağrılır.
async function sendBookingInvitation({
  reservationId,
  email,
  guestName
}) {
  if (!IS_TEST) return;

  if (
    !Number.isSafeInteger(reservationId) ||
    reservationId <= 0 ||
    typeof email !== "string" ||
    !email.trim()
  ) {
    throw new Error("Rezervasyon e-posta bilgileri geçersiz.");
  }

  const token = jwt.sign(
    {
      reservationId,
      email: email.trim().toLowerCase()
    },
    getSecret(),
    {
      algorithm: "HS256",
      issuer: "nova-stay",
      audience: "nova-stay-guest-access",
      expiresIn: "24h"
    }
  );

  const link =
    `http://localhost:${process.env.PORT || 3001}` +
    `/guest-reservation/${encodeURIComponent(token)}`;

  const testAccount = await nodemailer.createTestAccount();

  const transporter = nodemailer.createTransport({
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
    to: email.trim(),
    subject: `NOVA STAY | Rezervasyon #${reservationId}`,
    text: [
      `Merhaba ${guestName || "Değerli Misafirimiz"},`,
      "",
      "Rezervasyonunuz başarıyla oluşturuldu.",
      `Rezervasyon numarası: #${reservationId}`,
      "",
      "Rezervasyonunuzu görüntülemek için:",
      link,
      "",
      "Hesap oluşturmanız veya kod girmeniz gerekmez.",
      "Bu bağlantı 24 saat geçerlidir.",
      "Bağlantıyı başkalarıyla paylaşmayın.",
      "",
      "Bu mesaj Ethereal test ortamında oluşturulmuştur."
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;max-width:540px;
                  margin:24px auto;color:#17263d;line-height:1.6">
        <h1 style="letter-spacing:3px">NOVA STAY</h1>
        <h2>Rezervasyonunuz oluşturuldu!</h2>
        <p>Merhaba ${escapeHtml(guestName || "Değerli Misafirimiz")},</p>
        <p>Rezervasyon numaranız: <strong>#${reservationId}</strong></p>
        <p>
          Aşağıdaki bağlantıyla rezervasyonunuzu
          doğrudan görüntüleyebilirsiniz.
        </p>
        <p style="margin:30px 0">
          <a href="${escapeHtml(link)}"
             style="background:#172d4b;color:white;
                    padding:15px 24px;border-radius:8px;
                    text-decoration:none;display:inline-block">
            Rezervasyonumu Görüntüle
          </a>
        </p>
        <p style="font-size:13px;color:#65748a">
          Hesap açmanız veya doğrulama kodu girmeniz gerekmez.
          Bağlantı 24 saat geçerlidir ve paylaşılmamalıdır.
        </p>
        <p style="font-size:12px;color:#65748a">
          Ethereal test e-postası — gerçek adrese teslim edilmez.
        </p>
      </div>
    `
  });

  console.log(
    `[NOVA STAY] #${reservationId} otomatik e-posta:`,
    nodemailer.getTestMessageUrl(info)
  );
}

// Bağlantı üzerinden salt okunur rezervasyon görüntüleme.
guestAccessRouter.get("/:token", async (req, res) => {
  res.set({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
  });

  if (!IS_TEST) {
    return res.status(503).send("Test erişimi kapalı.");
  }

  let payload;

  try {
    payload = jwt.verify(req.params.token, getSecret(), {
      algorithms: ["HS256"],
      issuer: "nova-stay",
      audience: "nova-stay-guest-access"
    });
  } catch {
    return res.status(403).send(
      "Bağlantı geçersiz veya süresi dolmuş."
    );
  }

  if (
    !Number.isSafeInteger(payload.reservationId) ||
    payload.reservationId <= 0 ||
    typeof payload.email !== "string"
  ) {
    return res.status(403).send("Geçersiz bağlantı.");
  }

  try {
    const result = await pool.query(
      `SELECT
         b.id,
         b.status,
         b.check_in,
         b.check_out,
         b.total_price,
         g.full_name,
         r.room_number
       FROM reservations b
       JOIN guests g ON g.id = b.guest_id
       JOIN rooms r ON r.id = b.room_id
       WHERE b.id = $1
         AND LOWER(TRIM(g.email)) = $2`,
      [payload.reservationId, payload.email]
    );

    if (result.rowCount !== 1) {
      return res.status(404).send(
        "Rezervasyon bulunamadı."
      );
    }

    const booking = result.rows[0];

    const statusLabels = {
      pending: "Onay bekliyor",
      confirmed: "Onaylandı",
      cancelled: "İptal edildi"
    };

    const status =
      statusLabels[booking.status] || booking.status;

    const amount = Number(booking.total_price)
      .toLocaleString("tr-TR", {
        style: "currency",
        currency: "TRY"
      });

    return res.status(200).send(`
      <!doctype html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport"
              content="width=device-width, initial-scale=1">
        <title>NOVA STAY | Rezervasyon</title>
        <style>
          body {
            margin: 0;
            background: #f3f5f8;
            font-family: Arial, sans-serif;
            color: #20304a;
          }
          main {
            max-width: 560px;
            margin: 60px auto;
            padding: 32px;
            background: white;
            border-radius: 18px;
            box-shadow: 0 10px 40px #142b4312;
          }
          h1 { letter-spacing: 3px; font-size: 24px; }
          h2 { margin: 28px 0; }
          .row {
            display: flex;
            justify-content: space-between;
            gap: 16px;
            padding: 14px 0;
            border-bottom: 1px solid #e9edf2;
          }
          .row strong { text-align: right; }
          .note { color: #637087; font-size: 14px; }
          @media (max-width: 620px) {
            main { margin: 16px; padding: 22px; }
          }
        </style>
      </head>
      <body>
        <main>
          <h1>NOVA STAY</h1>
          <p class="note">REZERVASYON DETAYLARI</p>
          <h2>Rezervasyon #${booking.id}</h2>
          <div class="row">
            <span>Misafir</span>
            <strong>${escapeHtml(booking.full_name)}</strong>
          </div>
          <div class="row">
            <span>Durum</span>
            <strong>${escapeHtml(status)}</strong>
          </div>
          <div class="row">
            <span>Oda</span>
            <strong>${escapeHtml(booking.room_number)}</strong>
          </div>
          <div class="row">
            <span>Giriş</span>
            <strong>${escapeHtml(formatDate(booking.check_in))}</strong>
          </div>
          <div class="row">
            <span>Çıkış</span>
            <strong>${escapeHtml(formatDate(booking.check_out))}</strong>
          </div>
          <div class="row">
            <span>Toplam</span>
            <strong>${escapeHtml(amount)}</strong>
          </div>
          <p class="note">
            Bu sayfa rezervasyon bilgilerini görüntülemek içindir.
            Rezervasyon değişiklikleri burada yapılamaz.
          </p>
        </main>
      </body>
      </html>
    `);
  } catch (err) {
    console.error(
      "Guest reservation access error:",
      err.message
    );

    return res.status(500).send(
      "Rezervasyon bilgileri yüklenemedi."
    );
  }
});

module.exports = {
  sendBookingInvitation,
  guestAccessRouter
};
