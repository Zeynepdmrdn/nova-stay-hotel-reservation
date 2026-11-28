const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

function publicUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role
  };
}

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

    return res.status(201).json({
      success: true,
      message: "Kullanici kaydi olusturuldu.",
      user: publicUser(result.rows[0])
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

// POST /api/auth/login - E-posta ve sifreyle oturum ac
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    email.trim().length > 150 ||
    typeof password !== "string" ||
    password.length === 0
  ) {
    return res.status(400).json({
      success: false,
      message: "Gecerli e-posta ve sifre giriniz."
    });
  }

  if (
    typeof process.env.JWT_SECRET !== "string" ||
    process.env.JWT_SECRET.length < 32
  ) {
    console.error("JWT_SECRET missing or too short in server/.env");
    return res.status(500).json({
      success: false,
      message: "Sunucu kimlik dogrulama ayari eksik."
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, full_name, email, role, password_hash
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    const user = result.rows[0];
    const validPassword = user
      ? await bcrypt.compare(password, user.password_hash)
      : false;

    // E-postanin kayitli olup olmadigi aciklanmaz.
    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: "E-posta veya sifre hatali."
      });
    }

    const token = jwt.sign({}, process.env.JWT_SECRET, {
      algorithm: "HS256",
      subject: String(user.id),
      issuer: "nova-stay",
      audience: "nova-stay-users",
      expiresIn: "2h"
    });

    return res.status(200).json({
      success: true,
      message: "Giris basarili.",
      token,
      tokenType: "Bearer",
      expiresIn: "2h",
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Giris islemi tamamlanamadi."
    });
  }
});

// GET /api/auth/me - JWT ile oturum dogrulama
router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, email, role
       FROM users
       WHERE id = $1`,
      [req.auth.userId]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Kullanici oturumu artik gecerli degil."
      });
    }

    return res.status(200).json({
      success: true,
      user: publicUser(result.rows[0])
    });
  } catch (error) {
    console.error("Get profile error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Kullanici bilgileri alinamadi."
    });
  }
});

module.exports = router;
