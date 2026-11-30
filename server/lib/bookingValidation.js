// Shared, server-side booking validation (no database dependency).
const DAY_MS = 86_400_000;

function parseBookingDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return null;
  }
  return date;
}

function todayLocalString() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function validGuestCount(value) {
  if (typeof value !== "number" && typeof value !== "string") return false;
  if (typeof value === "string" && value.trim() === "") return false;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 1 && count <= 20;
}

function validateStay(checkIn, checkOut) {
  const start = parseBookingDate(checkIn);
  const end = parseBookingDate(checkOut);
  if (!start || !end || checkIn < todayLocalString() || end <= start) return null;
  const nights = (end.getTime() - start.getTime()) / DAY_MS;
  if (!Number.isSafeInteger(nights) || nights < 1 || nights > 365) return null;
  return { nights, start, end };
}

module.exports = { parseBookingDate, todayLocalString, validGuestCount, validateStay };
