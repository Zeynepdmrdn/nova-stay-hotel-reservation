// NOVA STAY - admin'e ozel gercek zamanli rezervasyon bildirimleri.
// Event'lerde misafir adi/e-posta/telefon gibi kisisel bilgi paylasilmaz.
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const pool = require("./db");

let io = null;

function setupRealtime(httpServer) {
  if (io) return io;

  io = new Server(httpServer, {
    cors: {
      origin: [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174"
      ],
      methods: ["GET", "POST"]
    }
  });

  // Baglanti sirasinda JWT ve admin rolu sunucuda kontrol edilir.
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    const secret = process.env.JWT_SECRET;

    if (typeof token !== "string" || !token ||
        typeof secret !== "string" || secret.length < 32) {
      return next(new Error("Yetkisiz Socket.IO baglantisi."));
    }

    try {
      const decoded = jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: "nova-stay",
        audience: "nova-stay-users"
      });
      const userId = Number(decoded.sub);
      if (!Number.isSafeInteger(userId) || userId <= 0) {
        return next(new Error("Gecersiz kullanici."));
      }

      // Rolu token'dan degil, her yeni baglantida veritabanindan aliyoruz.
      const result = await pool.query(
        "SELECT role FROM users WHERE id = $1",
        [userId]
      );
      if (result.rows[0]?.role !== "admin") {
        return next(new Error("Yonetici yetkisi gerekli."));
      }
      socket.data.userId = userId;
      return next();
    } catch (_error) {
      return next(new Error("Oturum gecersiz veya yetki yok."));
    }
  });

  io.on("connection", (socket) => {
    socket.join("admins");
    socket.emit("realtime:ready", { message: "Canli bildirim baglandi." });
  });

  return io;
}

// Yalnizca admin odasina kucuk metadata gonderiyoruz.
function emitToAdmins(eventName, { reservationId, status } = {}) {
  if (!io || !["reservation:created", "reservation:updated", "reservation:deleted"].includes(eventName)) {
    return;
  }
  const id = Number(reservationId);
  if (!Number.isSafeInteger(id) || id <= 0) return;

  io.to("admins").emit(eventName, {
    reservationId: id,
    ...(status ? { status } : {}),
    emittedAt: new Date().toISOString()
  });
}

module.exports = { setupRealtime, emitToAdmins };
