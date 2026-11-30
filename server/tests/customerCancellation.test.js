/** 24 - Musteri rezervasyon iptali: Jest/Supertest, gercek DB kullanilmaz. */
const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../db", () => ({ query: jest.fn(), connect: jest.fn() }));
jest.mock("../realtime", () => ({ emitToAdmins: jest.fn() }));
const pool = require("../db");
const { emitToAdmins } = require("../realtime");
const router = require("../routes/customerReservations");
const previousSecret = process.env.JWT_SECRET;
const testSecret = "novastay-24-tests-only-not-for-production-secret";
process.env.JWT_SECRET = testSecret;

const app = express();
app.use(express.json());
app.use("/api/customer", router);
const auth = (id = 7) => ({ Authorization: `Bearer ${jwt.sign({}, testSecret, {
  subject: String(id), issuer: "nova-stay", audience: "nova-stay-users",
  algorithm: "HS256", expiresIn: "2h"
})}` });

beforeEach(() => jest.resetAllMocks());
afterAll(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret; });

test("musteri iptali - tokensiz istek 401", async () => {
  await request(app).patch("/api/customer/reservations/2/cancel").expect(401);
  expect(pool.query).not.toHaveBeenCalled();
});

test("musteri iptali - gecersiz ID 400", async () => {
  await request(app).patch("/api/customer/reservations/abc/cancel")
    .set(auth()).expect(400);
  expect(pool.query).not.toHaveBeenCalled();
});

test("musteri iptali - baskasina ait kayit 404", async () => {
  pool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] })
    .mockResolvedValueOnce({ rowCount: 0, rows: [] });
  await request(app).patch("/api/customer/reservations/6/cancel")
    .set(auth(7)).expect(404);
  expect(pool.query.mock.calls[0][1]).toEqual([6, 7]);
  expect(emitToAdmins).not.toHaveBeenCalled();
});

test("musteri iptali - iptal edilmis kayit 409", async () => {
  pool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] })
    .mockResolvedValueOnce({ rowCount: 1, rows: [{ status: "cancelled" }] });
  await request(app).patch("/api/customer/reservations/6/cancel")
    .set(auth(7)).expect(409);
  expect(emitToAdmins).not.toHaveBeenCalled();
});

test("musteri iptali - kendi gelecek rezervasyonu 200 ve admin bildirimi", async () => {
  pool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 6, status: "cancelled" }] });
  const result = await request(app).patch("/api/customer/reservations/6/cancel")
    .set(auth(7)).expect(200);
  expect(result.body.reservation).toEqual({ id: 6, status: "cancelled" });
  expect(pool.query.mock.calls[0][0]).toContain("user_id = $2");
  expect(pool.query.mock.calls[0][0]).toContain("check_in > CURRENT_DATE");
  expect(emitToAdmins).toHaveBeenCalledWith("reservation:updated", {
    reservationId: 6, status: "cancelled"
  });
});
