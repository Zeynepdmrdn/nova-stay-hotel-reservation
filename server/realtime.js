// NOVA STAY - JWT korumali yonetici bildirimleri.
// Olaylarda misafir adi, e-posta ve telefon gibi kisisel bilgiler gonderilmez.
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const pool = require("./db");

const ROLE_RECHECK_MS = 30_000;
const MAX_TIMEOUT_MS = 2_147_483_647;
const ALLOWED_EVENTS = new Set([
  "reservation:created",
  "reservation:updated",
  "reservation:deleted"
]);

let io = null;

// Socket.IO baglantisini yalnizca tokeni gecerli ve DB rolu admin olanlar acabilir.
async function authorizeAdminSocket(socket) {
  const token = socket.handshake?.auth?.token;
  const secret = process.env.JWT_SECRET;

  if (typeof token !== "string" || token.length === 0 ||
      typeof secret !== "string" || secret.length < 32) {
    throw new Error("Yetkisiz Socket.IO baglantisi.");
  }

  let decoded;
  try {
    decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer: "nova-stay",
      audience: "nova-stay-users"
    });
  } catch (_) {
    throw new Error("Gecersiz veya suresi dolmus oturum.");
  }

  const userId = Number(decoded.sub);
  const expiresAt = Number(decoded.exp) * 1000;
  if (!Number.isSafeInteger(userId) || userId <= 0 ||
      !Number.isSafeInteger(Number(decoded.exp)) ||
      !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error("Gecersiz kullanici oturumu.");
  }

  // Rol JWT payload'undan alinmaz; aktif veritabani kaydi esas alinir.
  const result = await pool.query(
    "SELECT role FROM users WHERE id = $1",
    [userId]
  );
  if (result.rows[0]?.role !== "admin") {
    throw new Error("Yonetici yetkisi gerekli.");
  }

  socket.data.userId = userId;
  socket.data.authExpiresAt = expiresAt;
}

// Tokenin suresi doldugunda veya kullanicinin admin yetkisi kaldirildiginda
// halihazirda acik olan baglantinin da kapatilmasi saglanir.
function monitorAdminSocket(socket) {
  const userId = socket.data.userId;
  const expiresAt = socket.data.authExpiresAt;
  if (!Number.isSafeInteger(userId) || !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now()) {
    socket.disconnect(true);
    return;
  }

  socket.join("admins");

  const remainingMs = expiresAt - Date.now();
  const expiryTimer = setTimeout(
    () => socket.disconnect(true),
    Math.min(remainingMs, MAX_TIMEOUT_MS)
  );
  expiryTimer.unref?.();

  let checkingRole = false;
  const roleTimer = setInterval(async () => {
    if (checkingRole) return;
    checkingRole = true;
    try {
      const result = await pool.query(
        "SELECT role FROM users WHERE id = $1",
        [userId]
      );
      // Veritabani erisilemezse guvenli tarafta kalip baglantiyi kapat.
      if (result.rows[0]?.role !== "admin") {
        socket.disconnect(true);
      }
    } catch (error) {
      console.error("Socket role recheck error:", error.message);
      socket.disconnect(true);
    } finally {
      checkingRole = false;
    }
  }, ROLE_RECHECK_MS);
  roleTimer.unref?.();

  socket.on("disconnect", () => {
    clearTimeout(expiryTimer);
    clearInterval(roleTimer);
  });

  socket.emit("realtime:ready", { message: "Canli bildirim baglandi." });
}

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

  io.use((socket, next) => {
    authorizeAdminSocket(socket)
      .then(() => next())
      .catch(() => next(new Error("Oturum gecersiz veya admin yetkisi yok.")));
  });

  io.on("connection", monitorAdminSocket);
  return io;
}

function emitToAdmins(eventName, { reservationId, status } = {}) {
  if (!io || !ALLOWED_EVENTS.has(eventName)) return;
  const id = Number(reservationId);
  if (!Number.isSafeInteger(id) || id <= 0) return;

  io.to("admins").emit(eventName, {
    reservationId: id,
    ...(status ? { status } : {}),
    emittedAt: new Date().toISOString()
  });
}

module.exports = {
  setupRealtime,
  emitToAdmins,
  authorizeAdminSocket,
  monitorAdminSocket
};
