const express = require("express");
const bcrypt = require("bcrypt");
const pool = require("../db");

const router = express.Router();

// POST /api/auth/register - Yeni kullanici kaydi
router.post("/register", async (req, res) => {
  const { fullName, email, password } = req.body || {};

  if (
    typeof fullName !== "string" ||
    fullName.trim().length < 2 ||
    fullName.trim().length > 150 ||
    typeof email !== "string" ||
    email.trim().length > 150 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(400).json({
      success: false,
      message: "Ad soyad (2-150 karakter), gecerli e-posta ve 8+ karakterlik sifre giriniz (sifre en fazla 72 bayt)."
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'user')
       RETURNING id, full_name, email, role`,
      [fullName.trim(), normalizedEmail, passwordHash]
    );

    const user = result.rows[0];
    return res.status(201).json({
      success: true,
      message: "Kullanici kaydi olusturuldu.",
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Bu e-posta adresi zaten kayitli."
      });
    }

    console.error("Register error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Kayit islemi tamamlanamadi."
    });
  }
});

module.exports = router;
