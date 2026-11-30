/**
 * NOVA STAY - API otomatik testleri
 * Jest + Supertest; gercek veritabanina baglanmaz.
 * Gercek auth/admin route'lari kullanilir, ../db mock'lanir.
 */

const express = require("express");
const request = require("supertest");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

// Bu mock, ../routes/auth ve ../routes/admin yuklenmeden ONCE uygulanir.
jest.mock("../db", () => ({
  query: jest.fn(),
  connect: jest.fn()
}));

const pool = require("../db");
const authRouter = require("../routes/auth");
const adminRouter = require("../routes/admin");

const originalJwtSecret = process.env.JWT_SECRET;
// Yalnizca bu test surecinde kullanilir; gercek .env degistirilmez.
const TEST_JWT_SECRET = "nova-stay-test-only-secret-not-for-production-2026";
process.env.JWT_SECRET = TEST_JWT_SECRET;

const app = express();
app.use(express.json());
app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);

function makeToken(userId = 1) {
  return jwt.sign({}, TEST_JWT_SECRET, {
    algorithm: "HS256",
    subject: String(userId),
    issuer: "nova-stay",
    audience: "nova-stay-users",
    expiresIn: "2h"
  });
}

function mockRole(role = "admin") {
  pool.query.mockImplementation(async (sql) => {
    if (sql.includes("SELECT role FROM users WHERE id = $1")) {
      return { rows: [{ role }], rowCount: 1 };
    }
    throw new Error("Beklenmeyen SQL sorgusu: " + sql.slice(0, 80));
  });
}

beforeEach(() => {
  jest.resetAllMocks();
});

afterAll(() => {
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

describe("Kullanici kaydi ve girisi", () => {
  test("1) Hatali kayit bilgileri 400 doner", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "A", email: "yanlis", password: "123" })
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("2) Gecerli kayit 201 doner ve sifre bcrypt ile hash'lenir", async () => {
    const password = "Test!2026Nova";
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 11, full_name: "Deneme Kullanici", email: "deneme@example.com", role: "user" }],
      rowCount: 1
    });

    const response = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Deneme Kullanici", email: "DENEME@example.com", password })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.user.role).toBe("user");
    expect(response.body.user.email).toBe("deneme@example.com");
    expect(response.body).not.toHaveProperty("password");

    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain("INSERT INTO users");
    expect(sql).toContain("'user'");
    expect(params[1]).toBe("deneme@example.com");
    expect(params[2]).not.toBe(password);
    expect(await bcrypt.compare(password, params[2])).toBe(true);
  });

  test("3) Kayitli e-posta 409 doner", async () => {
    pool.query.mockRejectedValueOnce({ code: "23505" });

    const response = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "Deneme Kullanici", email: "deneme@example.com", password: "Test!2026Nova" })
      .expect(409);

    expect(response.body.success).toBe(false);
  });

  test("4) Hatali parola ile giris 401 doner", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 11,
        full_name: "Deneme Kullanici",
        email: "deneme@example.com",
        role: "user",
        password_hash: await bcrypt.hash("DogruSifre123!", 4)
      }],
      rowCount: 1
    });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "deneme@example.com", password: "YanlisSifre123!" })
      .expect(401);

    expect(response.body.success).toBe(false);
    expect(response.body).not.toHaveProperty("token");
  });

  test("5) Dogru parola ile giris 200 ve dogrulanabilir JWT doner", async () => {
    const password = "DogruSifre123!";
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 11,
        full_name: "Deneme Kullanici",
        email: "deneme@example.com",
        role: "user",
        password_hash: await bcrypt.hash(password, 4)
      }],
      rowCount: 1
    });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "deneme@example.com", password })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.tokenType).toBe("Bearer");
    expect(response.body.token).toEqual(expect.any(String));
    const decoded = jwt.verify(response.body.token, TEST_JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "nova-stay",
      audience: "nova-stay-users"
    });
    expect(decoded.sub).toBe("11");
  });

  test("6) Tokensiz profil istegi 401 doner", async () => {
    const response = await request(app).get("/api/auth/me").expect(401);
    expect(response.body.success).toBe(false);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("7) Gecerli token ile kullanici profili 200 doner", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 11, full_name: "Deneme Kullanici", email: "deneme@example.com", role: "user" }],
      rowCount: 1
    });

    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${makeToken(11)}`)
      .expect(200);

    expect(response.body.user.id).toBe(11);
    expect(response.body.user.role).toBe("user");
  });
});

describe("Admin erisim kontrolu ve rezervasyon islemleri", () => {
  test("8) Tokensiz admin istegi 401 doner", async () => {
    const response = await request(app).get("/api/admin/summary").expect(401);
    expect(response.body.success).toBe(false);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("9) Normal kullanici admin endpoint'ine erisemez: 403", async () => {
    mockRole("user");

    const response = await request(app)
      .get("/api/admin/summary")
      .set("Authorization", `Bearer ${makeToken(11)}`)
      .expect(403);

    expect(response.body.success).toBe(false);
  });

  test("10) Admin ozet verisini gorebilir: 200", async () => {
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes("SELECT role FROM users WHERE id = $1")) {
        return { rows: [{ role: "admin" }], rowCount: 1 };
      }
      if (sql.includes("COUNT(*) FILTER")) {
        return { rows: [{ total: 4, pending: 2, confirmed: 1, cancelled: 1 }], rowCount: 1 };
      }
      throw new Error("Beklenmeyen SQL sorgusu");
    });

    const response = await request(app)
      .get("/api/admin/summary")
      .set("Authorization", `Bearer ${makeToken(4)}`)
      .expect(200);

    expect(response.body).toMatchObject({ success: true, total: 4, pending: 2 });
  });

  test("11) Gecersiz durum filtresi 400 doner", async () => {
    mockRole("admin");
    const response = await request(app)
      .get("/api/admin/reservations?status=hatali")
      .set("Authorization", `Bearer ${makeToken(4)}`)
      .expect(400);

    expect(response.body.success).toBe(false);
  });

  test("12) Hatali rezervasyon ID'si 400 doner", async () => {
    mockRole("admin");
    await request(app)
      .get("/api/admin/reservations/abc")
      .set("Authorization", `Bearer ${makeToken(4)}`)
      .expect(400);
  });

  test("13) Olmayan rezervasyon detayi 404 doner", async () => {
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes("SELECT role FROM users WHERE id = $1")) {
        return { rows: [{ role: "admin" }], rowCount: 1 };
      }
      if (sql.includes("WHERE b.id = $1")) {
        return { rows: [], rowCount: 0 };
      }
      throw new Error("Beklenmeyen SQL sorgusu");
    });

    await request(app)
      .get("/api/admin/reservations/9999")
      .set("Authorization", `Bearer ${makeToken(4)}`)
      .expect(404);
  });

  test("14) Iptal edilmis rezervasyonu DELETE ile silme 204 doner", async () => {
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes("SELECT role FROM users WHERE id = $1")) {
        return { rows: [{ role: "admin" }], rowCount: 1 };
      }
      if (sql.includes("DELETE FROM reservations")) {
        return { rows: [{ id: 3 }], rowCount: 1 };
      }
      throw new Error("Beklenmeyen SQL sorgusu");
    });

    const response = await request(app)
      .delete("/api/admin/reservations/3")
      .set("Authorization", `Bearer ${makeToken(4)}`)
      .expect(204);

    expect(response.text).toBe("");
  });

  test("15) Gecersiz PATCH durumu 400 doner", async () => {
    mockRole("admin");
    await request(app)
      .patch("/api/admin/reservations/3/status")
      .set("Authorization", `Bearer ${makeToken(4)}`)
      .send({ status: "unknown" })
      .expect(400);

    expect(pool.connect).not.toHaveBeenCalled();
  });

  test("16) Arama, filtre ve sayfalama 200 doner; SQL parametreleri dogrudur", async () => {
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes("SELECT role FROM users WHERE id = $1")) {
        return { rows: [{ role: "admin" }], rowCount: 1 };
      }
      if (sql.includes("SELECT COUNT(*)::int AS total")) {
        return { rows: [{ total: 21 }], rowCount: 1 };
      }
      if (sql.includes("ORDER BY b.created_at DESC")) {
        return {
          rows: [{
            id: 9,
            guest_name: "Zeynep Test",
            guest_email: "test@example.com",
            guest_phone: "5550000000",
            room_number: "101",
            room_type: "Standard Oda",
            check_in: "2026-12-10",
            check_out: "2026-12-12",
            total_price: "3600.00",
            status: "confirmed",
            created_at: "2026-11-29T12:00:00.000Z"
          }],
          rowCount: 1
        };
      }
      throw new Error("Beklenmeyen SQL sorgusu");
    });

    const response = await request(app)
      .get("/api/admin/reservations?page=2&status=confirmed&search=Zeynep")
      .set("Authorization", `Bearer ${makeToken(4)}`)
      .expect(200);

    expect(response.body).toMatchObject({
      success: true,
      page: 2,
      pageSize: 20,
      total: 21,
      totalPages: 2,
      search: "Zeynep"
    });
    expect(response.body.reservations[0].guestName).toBe("Zeynep Test");
    const listCall = pool.query.mock.calls.find(([sql]) => sql.includes("ORDER BY b.created_at DESC"));
    expect(listCall[1]).toEqual(["confirmed", "Zeynep", null, 20, 20]);
  });
});
