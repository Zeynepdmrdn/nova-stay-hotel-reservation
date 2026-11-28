// Rolleri JWT icinden degil, her istekte PostgreSQL'den denetler.
// Boylece rolu degistirilmis veya hesabi silinmis kullanici eski JWT ile
// yonetici yetkisini kullanamaz.
const pool = require("../db");

function requireRole(...allowedRoles) {
  return async function roleGuard(req, res, next) {
    // requireAuth bu middleware'den ONCE calismalidir.
    if (!req.auth || !Number.isSafeInteger(req.auth.userId)) {
      return res.status(401).json({
        success: false,
        message: "Giris yapmaniz gerekiyor."
      });
    }

    try {
      const result = await pool.query(
        "SELECT role FROM users WHERE id = $1",
        [req.auth.userId]
      );

      if (result.rows.length === 0) {
        return res.status(401).json({
          success: false,
          message: "Kullanici hesabi bulunamadi."
        });
      }

      const role = result.rows[0].role;

      if (!allowedRoles.includes(role)) {
        return res.status(403).json({
          success: false,
          message: "Bu islem icin yetkiniz bulunmuyor."
        });
      }

      req.auth.role = role;
      return next();
    } catch (error) {
      console.error("Role check error:", error.message);
      return res.status(500).json({
        success: false,
        message: "Yetki kontrolu yapilamadi."
      });
    }
  };
}

module.exports = requireRole;
