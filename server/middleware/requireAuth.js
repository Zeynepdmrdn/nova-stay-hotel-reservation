const jwt = require("jsonwebtoken");

function requireAuth(req, res, next) {
  const authHeader = req.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);

  if (!match) {
    return res.status(401).json({
      success: false,
      message: "Giris yapmaniz gerekiyor."
    });
  }

  const secret = process.env.JWT_SECRET;
  if (typeof secret !== "string" || secret.length < 32) {
    console.error("JWT_SECRET missing or too short in server/.env");
    return res.status(500).json({
      success: false,
      message: "Sunucu kimlik dogrulama ayari eksik."
    });
  }

  try {
    const decoded = jwt.verify(match[1].trim(), secret, {
      algorithms: ["HS256"],
      issuer: "nova-stay",
      audience: "nova-stay-users"
    });

    const userId = Number(decoded.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new Error("Invalid subject");
    }

    // Yetkiler ileride veri tabanindan kontrol edilecek.
    req.auth = { userId };
    return next();
  } catch (_error) {
    return res.status(401).json({
      success: false,
      message: "Oturum gecersiz veya suresi dolmus."
    });
  }
}

module.exports = requireAuth;
