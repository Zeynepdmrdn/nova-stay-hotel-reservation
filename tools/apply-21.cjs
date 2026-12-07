/*
 * NOVA STAY commit 21 - mevcut dosyalara guvenli, bir kez uygulanabilir yama.
 * Kullanim: projenin kok klasorunden `node tools/apply-21.cjs`.
 */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const root = process.cwd();
const files = {
  index: path.join(root, "server", "index.js"),
  admin: path.join(root, "server", "routes", "admin.js"),
  dashboard: path.join(root, "client", "src", "AdminDashboard.jsx"),
  css: path.join(root, "client", "src", "AdminDashboard.css"),
  realtime: path.join(root, "server", "realtime.js")
};
for (const [label, file] of Object.entries(files)) {
  if (!fs.existsSync(file)) {
    console.error(`Eksik dosya (${label}): ${file}`);
    process.exit(1);
  }
}
const originals = Object.fromEntries(
  Object.entries(files).filter(([label]) => label !== "realtime")
    .map(([label, file]) => [label, fs.readFileSync(file, "utf8")])
);
// Windows/PowerShell may use CRLF line endings. Normalize only while matching.
// When saving, preserve each file's original style.
const updates = Object.fromEntries(
  Object.entries(originals).map(([label, content]) =>
    [label, content.replace(/\r\n/g, "\n")]
  )
);

// Her degisiklik tek bir benzersiz kod noktasina yapilmali.
function replaceOne(label, needle, replacement, already) {
  let s = updates[label];
  if (s.includes(already || replacement)) return;
  const count = s.split(needle).length - 1;
  if (count === 1) {
    updates[label] = s.replace(needle, () => replacement);
    return;
  }
  // Iki satir arasinda bos satir veya farkli girinti olabilir.
  // Yalnizca bosluk/satir sonu farklarini eslestir; baska kodu gecme.
  const escapeRegex = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const flexible = new RegExp(
    needle.split("\n").map((part) => escapeRegex(part.trim())).join("\\s*"),
    "g"
  );
  const matches = [...s.matchAll(flexible)];
  if (matches.length !== 1) {
    throw new Error(`${label}: Aranan kod eslesmedi (tam: ${count}, bosluk esnek: ${matches.length}). \nAranan baslangic: ${needle.split("\n")[0]}`);
  }
  updates[label] = s.replace(flexible, () => replacement);
}

try {
  // Express ve Socket.IO ayni HTTP sunucusunu kullanir.
  replaceOne("index",
    'const pool = require("./db");',
    'const pool = require("./db");\nconst { createServer } = require("node:http");\nconst { setupRealtime, emitToAdmins } = require("./realtime");',
    'const { setupRealtime, emitToAdmins } = require("./realtime");');
  replaceOne("index",
    'const app = express();',
    'const app = express();\nconst httpServer = createServer(app);\nsetupRealtime(httpServer);',
    'setupRealtime(httpServer);');
  replaceOne("index",
    'app.listen(PORT, () => {',
    'httpServer.listen(PORT, () => {',
    'httpServer.listen(PORT, () => {');
  replaceOne("index",
    'await client.query("COMMIT");\n    res.status(201).json({',
    'await client.query("COMMIT");\n    emitToAdmins("reservation:created", {\n      reservationId: booking.rows[0].id,\n      status: booking.rows[0].status\n    });\n    res.status(201).json({',
    'emitToAdmins("reservation:created"');

  // Sadece basarili durum degisikligi/silme sonrasi bildirim.
  replaceOne("admin",
    'const requireRole = require("../middleware/requireRole");',
    'const requireRole = require("../middleware/requireRole");\nconst { emitToAdmins } = require("../realtime");',
    'const { emitToAdmins } = require("../realtime");');
  replaceOne("admin",
    'await client.query("COMMIT");\n    return res.status(200).json({ success: true, reservation: updated.rows[0] });',
    'await client.query("COMMIT");\n    if (current !== updated.rows[0].status) {\n      emitToAdmins("reservation:updated", { reservationId: id, status: updated.rows[0].status });\n    }\n    return res.status(200).json({ success: true, reservation: updated.rows[0] });',
    'emitToAdmins("reservation:updated"');
  replaceOne("admin",
    'if (deleted.rowCount === 1) {\n      return res.status(204).end();',
    'if (deleted.rowCount === 1) {\n      emitToAdmins("reservation:deleted", { reservationId: id });\n      return res.status(204).end();',
    'emitToAdmins("reservation:deleted"');

  replaceOne("dashboard",
    'import { useEffect, useState } from "react";',
    'import { useEffect, useState } from "react";\nimport { io } from "socket.io-client";',
    'import { io } from "socket.io-client";');
  replaceOne("dashboard",
    'const [reloadVersion, setReloadVersion] = useState(0);',
    'const [reloadVersion, setReloadVersion] = useState(0);\n  const [socketConnected, setSocketConnected] = useState(false);',
    'const [socketConnected, setSocketConnected]');

  const effect = `  // Socket.IO admin baglantisi: yeni rezervasyonlar sayfa yenilemeden gorunur.
  useEffect(() => {
    if (!token) {
      setSocketConnected(false);
      return undefined;
    }

    const socket = io(API_URL, { auth: { token } });
    socket.on("connect", () => setSocketConnected(true));
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", () => setSocketConnected(false));

    socket.on("reservation:created", (event) => {
      setNotice(\`Yeni rezervasyon #\${event.reservationId} geldi!\`);
      setReloadVersion((v) => v + 1);
    });
    socket.on("reservation:updated", (event) => {
      setNotice(\`Rezervasyon #\${event.reservationId} durumu degisti.\`);
      setDetail((current) => current?.id === event.reservationId
        ? { ...current, status: event.status } : current);
      setReloadVersion((v) => v + 1);
    });
    socket.on("reservation:deleted", (event) => {
      setNotice(\`Rezervasyon #\${event.reservationId} silindi.\`);
      setDetail((current) => current?.id === event.reservationId ? null : current);
      setReloadVersion((v) => v + 1);
    });

    return () => socket.disconnect();
  }, [token]);

`;
  replaceOne("dashboard",
    '  function logOut(message = "") {',
    effect + '  function logOut(message = "") {',
    'socket.on("reservation:created"');

  replaceOne("dashboard",
    '          <div className="admin-stats" aria-label="Rezervasyon istatistikleri">',
    '          <p className={socketConnected ? "admin-live admin-live-on" : "admin-live"} role="status">\n            {socketConnected ? "● Canlı bildirim bağlı" : "○ Canlı bildirim bağlantısı bekleniyor"}\n          </p>\n          <div className="admin-stats" aria-label="Rezervasyon istatistikleri">',
    'Canlı bildirim bağlantısı bekleniyor');

  const css = `
/* 21: Socket.IO canli durum gostergesi */
.admin-live { margin: 0 0 14px; color: #8c5b19; font-size: 13px; font-weight: 650; }
.admin-live-on { color: #207149; }
`;
  if (!updates.css.includes("/* 21: Socket.IO canli durum gostergesi */")) {
    updates.css = updates.css.trimEnd() + "\n" + css;
  }

  // Tum degisiklikler belirlendikten sonra diske yaz: yarim yama yok.
  const backup = fs.mkdtempSync(path.join(os.tmpdir(), "novastay21-yedek-"));
  for (const [label, file] of Object.entries(files)) {
    if (!(label in originals)) continue;
    const updated = originals[label].includes("\r\n")
      ? updates[label].replace(/\n/g, "\r\n")
      : updates[label];
    if (updated === originals[label]) continue;
    fs.writeFileSync(path.join(backup, label + path.extname(file)), originals[label], "utf8");
    fs.writeFileSync(file, updated, "utf8");
    console.log("Guncellendi:", path.relative(root, file));
  }
  console.log("Tamamlandi. Eski surum yedekleri:", backup);
  console.log("Sonraki adim: npm paketlerini kurup sunucuyu yeniden baslatin.");
} catch (error) {
  console.error("HATA:", error.message);
  console.error("Dosyalara hicbir degisiklik uygulanmadi. Beklenmeyen dosyayi paylasin.");
  process.exit(1);
}
