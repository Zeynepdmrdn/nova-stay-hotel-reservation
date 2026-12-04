// NOVA STAY - Socket.IO JWT ve rol guvenligi testleri.
// Gercek PostgreSQL'e baglanmaz; veritabani mock kullanilir.
const jwt = require("jsonwebtoken");

jest.mock("../db", () => ({ query: jest.fn() }));
const pool = require("../db");
const { authorizeAdminSocket, monitorAdminSocket } = require("../realtime");

const originalSecret = process.env.JWT_SECRET;
const SECRET = "nova-stay-jest-only-secret-2026-not-for-production";
process.env.JWT_SECRET = SECRET;

function makeToken(userId = 7, options = {}) {
  return jwt.sign({}, SECRET, {
    algorithm: "HS256",
    subject: String(userId),
    issuer: "nova-stay",
    audience: "nova-stay-users",
    expiresIn: "2h",
    ...options
  });
}

function makeSocket(token) {
  const handlers = {};
  return {
    handshake: { auth: token === undefined ? {} : { token } },
    data: {},
    join: jest.fn(),
    emit: jest.fn(),
    on: jest.fn((event, handler) => { handlers[event] = handler; }),
    disconnect: jest.fn(() => { handlers.disconnect?.(); })
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.useRealTimers();
});

afterAll(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

test("Socket: token olmadan baglanti reddedilir", async () => {
  const socket = makeSocket();
  await expect(authorizeAdminSocket(socket)).rejects.toThrow("Yetkisiz");
  expect(pool.query).not.toHaveBeenCalled();
});

test("Socket: hatali imzali JWT reddedilir", async () => {
  const socket = makeSocket("sahte.jwt.token");
  await expect(authorizeAdminSocket(socket)).rejects.toThrow("Gecersiz");
  expect(pool.query).not.toHaveBeenCalled();
});

test("Socket: dogru JWT ama kullanici rolu admin degilse reddedilir", async () => {
  pool.query.mockResolvedValueOnce({ rows: [{ role: "user" }] });
  const socket = makeSocket(makeToken());
  await expect(authorizeAdminSocket(socket)).rejects.toThrow("Yonetici");
  expect(pool.query).toHaveBeenCalledWith(
    "SELECT role FROM users WHERE id = $1", [7]
  );
});

test("Socket: admin rolu DB'den dogrulanir ve baglantiya yazilir", async () => {
  pool.query.mockResolvedValueOnce({ rows: [{ role: "admin" }] });
  const socket = makeSocket(makeToken(8));
  await authorizeAdminSocket(socket);
  expect(socket.data.userId).toBe(8);
  expect(socket.data.authExpiresAt).toBeGreaterThan(Date.now());
});

test("Socket: token suresi dolunca acik baglanti kapanir", async () => {
  jest.useFakeTimers();
  const socket = makeSocket();
  socket.data = { userId: 7, authExpiresAt: Date.now() + 1000 };
  monitorAdminSocket(socket);
  expect(socket.join).toHaveBeenCalledWith("admins");
  jest.advanceTimersByTime(1000);
  expect(socket.disconnect).toHaveBeenCalledWith(true);
});

test("Socket: admin rolu kaldirilinca acik baglanti kapatilir", async () => {
  jest.useFakeTimers();
  pool.query.mockResolvedValueOnce({ rows: [{ role: "user" }] });
  const socket = makeSocket();
  socket.data = { userId: 7, authExpiresAt: Date.now() + 120_000 };
  monitorAdminSocket(socket);
  await jest.advanceTimersByTimeAsync(30_000);
  expect(socket.disconnect).toHaveBeenCalledWith(true);
});

test("Socket: rol sorgusunda veritabani hatasi olursa baglanti kapanir", async () => {
  jest.useFakeTimers();
  pool.query.mockRejectedValueOnce(new Error("test DB unreachable"));
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    const socket = makeSocket();
    socket.data = { userId: 7, authExpiresAt: Date.now() + 120_000 };
    monitorAdminSocket(socket);
    await jest.advanceTimersByTimeAsync(30_000);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  } finally {
    spy.mockRestore();
  }
});
