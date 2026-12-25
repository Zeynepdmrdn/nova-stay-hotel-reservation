"use strict";
// NOVA STAY - 25 non-destructive checks. Does not create/update/delete data.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(process.argv[2] || process.cwd());
const at = (p) => path.join(root, p);
const read = (p) => fs.readFileSync(at(p), "utf8");
const results = [];
let db = null;
function test(name, fn) {
  return Promise.resolve().then(fn).then((description) => {
    results.push({ name, status: "PASS", detail: description || "" });
    console.log(`PASS ${String(results.length).padStart(2, "0")} | ${name}`);
  }).catch((error) => {
    results.push({ name, status: "FAIL", detail: String(error.message || error).slice(0, 240) });
    console.log(`FAIL ${String(results.length).padStart(2, "0")} | ${name}: ${results.at(-1).detail}`);
  });
}
function expect(cond, msg = "Beklenen kosul saglanmadi") { if (!cond) throw Error(msg); }
function syntax(relative) {
  const result = spawnSync(process.execPath, ["--check", at(relative)], { encoding: "utf8", timeout: 20000 });
  expect(result.status === 0, (result.stderr || result.error?.message || "Node syntax check failed").slice(0, 210));
}
async function sql(statement, params = []) {
  if (!db) throw Error("PostgreSQL baglantisi kurulamadigi icin DB testi gecilemedi");
  return db.query(statement, params);
}
async function http(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try { return await fetch(`http://127.0.0.1:3001${url}`, { signal: controller.signal, redirect: "manual" }); }
  finally { clearTimeout(timer); }
}
(async () => {
  console.log("NOVA STAY | 25 OTOMATIK TEST | VERI DEGISTIRMEZ\n");
  const needed = [
    ["Backend giris dosyasi", "server/index.js"],
    ["React ana uygulama", "client/src/App.jsx"],
    ["Hesap etkinlestirme servisi", "server/services/accountActivation.js"],
    ["Etkinlestirme migration", "server/migrations/20261215_account_activation.sql"],
    ["Rezervasyon API dosyasi", "server/routes/customerReservations.js"],
    ["Kimlik dogrulama middleware", "server/middleware/requireAuth.js"],
    ["Etkinlestirme arayuzu", "client/src/AccountActivation.jsx"]
  ];
  for (const [name, rel] of needed) await test(name, () => expect(fs.existsSync(at(rel)), `${rel} bulunamadi`));
  for (const rel of ["server/index.js", "server/services/accountActivation.js", "server/routes/customerReservations.js", "server/middleware/requireAuth.js"])
    await test(`Sozdizimi: ${path.basename(rel)}`, () => syntax(rel));
  await test("Frontend uyelik tercihini API'ye iletiyor", () => expect(/accountAfterBooking\s*:/.test(read("client/src/App.jsx")), "App.jsx accountAfterBooking payload yok"));
  await test("Backend etkinlestirme rotasi bagli", () => expect(/app\.use\(\s*["']\/api\/account-activation["']/.test(read("server/index.js")), "Etkinlestirme app.use yok"));
  await test("Kayit sonrasi davet fonksiyonu mevcut", () => expect(/sendActivationEmail/.test(read("server/index.js")), "sendActivationEmail entegre degil"));
  await test("Check-in user_id yetkisi korunuyor", () => expect(/user_id\s*=\s*\$2/.test(read("server/routes/customerReservations.js")), "Sahiplik kosulu bulunamadi"));
  // 15 tests above; seven DB tests below.
  try { db = require(at("server/db.js")); } catch (err) { console.log("DB modul hatasi:", err.message); }
  await test("PostgreSQL baglantisi", async () => expect(Number((await sql("SELECT 1 AS ok")).rows[0].ok) === 1));
  await test("Temel tablolar mevcut", async () => {
    const r = await sql("SELECT to_regclass('public.users') AS users, to_regclass('public.guests') AS guests, to_regclass('public.reservations') AS reservations");
    expect(r.rows[0].users && r.rows[0].guests && r.rows[0].reservations);
  });
  await test("Aktivasyon tablosu mevcut", async () => expect(Boolean((await sql("SELECT to_regclass('public.booking_account_invitations') AS t")).rows[0].t)));
  await test("Normalize e-posta UNIQUE indeksi mevcut", async () => {
    const r = await sql("SELECT indisunique AS unique_index FROM pg_index WHERE indexrelid = to_regclass('public.users_email_unique_normalized')");
    expect(r.rowCount === 1 && r.rows[0].unique_index, "UNIQUE index eksik");
  });
  await test("Tekrarlanan kullanici e-postasi yok", async () => {
    const r = await sql("SELECT COUNT(*)::int AS n FROM (SELECT LOWER(TRIM(email)) FROM users GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1) d");
    expect(r.rows[0].n === 0, `${r.rows[0].n} tekrar var`);
  });
  await test("Gecersiz user_id referansi yok", async () => {
    const r = await sql("SELECT COUNT(*)::int AS n FROM reservations r LEFT JOIN users u ON u.id = r.user_id WHERE r.user_id IS NOT NULL AND u.id IS NULL");
    expect(r.rows[0].n === 0, `${r.rows[0].n} yetim rezervasyon var`);
  });
  await test("Gecersiz aktivasyon referansi yok", async () => {
    const r = await sql("SELECT COUNT(*)::int AS n FROM booking_account_invitations i LEFT JOIN reservations r ON r.id = i.reservation_id WHERE r.id IS NULL");
    expect(r.rows[0].n === 0, `${r.rows[0].n} yetim davet var`);
  });
  // Three safe, read-only HTTP requests. No passwords/tokens are sent.
  await test("API veritabani saglik endpoint'i", async () => {
    const r = await http("/api/db-health"); expect(r.status === 200, `HTTP ${r.status}`);
  });
  await test("Oturumsuz rezervasyon listesi engelleniyor", async () => {
    const r = await http("/api/customer/reservations"); expect(r.status === 401, `HTTP ${r.status} (beklenen 401)`);
  });
  await test("Gecersiz aktivasyon tokeni engelleniyor", async () => {
    const r = await http("/api/account-activation/inspect/gecersiz-token"); expect(r.status === 400, `HTTP ${r.status} (beklenen 400)`);
  });
  if (db && typeof db.end === "function") await db.end().catch(() => {});
  const passed = results.filter(r => r.status === "PASS").length;
  const failed = results.length - passed;
  console.log(`\nSONUC: ${passed}/${results.length} PASS | ${failed} FAIL`);
  const out = require("node:path").join(require("node:os").tmpdir(), "NOVA_STAY_25_TEST_RAPOR.json");
  try { fs.writeFileSync(out, JSON.stringify({createdAt:new Date().toISOString(), passed, failed, results}, null, 2), "utf8"); console.log(`Rapor: ${out}`); }
  catch (err) { console.log(`Rapor yazilamadi: ${err.message}`); }
  process.exitCode = failed ? 1 : 0;
})().catch((err) => { console.error(err); process.exitCode = 1; });
