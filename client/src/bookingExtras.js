// NOVA STAY 47: Frontend quotation only. The server must independently validate
// dates, capacity, availability and every price before saving a reservation.
export const EXTRA_CATALOG = Object.freeze([
  { id: 'breakfast', label: 'Kahvaltı', description: 'Misafir başına, gece başına', unit: 'guestNight', price: 320 },
  { id: 'airportTransfer', label: 'Havalimanı transferi', description: 'Rezervasyon başına tek yön', unit: 'booking', price: 950 },
  { id: 'lateCheckout', label: 'Geç çıkış talebi', description: 'Rezervasyon başına; müsaitliğe bağlı', unit: 'booking', price: 600 },
]);
const DAY_MS = 86_400_000;
const isISO = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''));
const parseUTC = value => {
  if (!isISO(value)) return NaN;
  const [y, m, d] = value.split('-').map(Number);
  const stamp = Date.UTC(y, m - 1, d);
  const date = new Date(stamp);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? stamp : NaN;
};
export function nightsBetween(checkIn, checkOut) {
  const a = parseUTC(checkIn), b = parseUTC(checkOut);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.round((b - a) / DAY_MS);
}
export function quoteReservation({ checkIn, checkOut, guests, nightlyPrice, selectedExtras = [], catalog = EXTRA_CATALOG }) {
  const nights = nightsBetween(checkIn, checkOut);
  const count = Number(guests);
  const price = Number(nightlyPrice);
  if (nights < 1 || !Number.isInteger(count) || count < 1 || count > 30 || !Number.isFinite(price) || price < 0) {
    return { valid: false, message: 'Geçerli tarih, misafir sayısı ve gecelik fiyat girin.', nights: 0, lines: [], total: 0 };
  }
  const allowed = new Map(catalog.map(e => [e.id, e]));
  const ids = [...new Set(selectedExtras)];
  if (ids.some(id => !allowed.has(id))) return { valid: false, message: 'Bilinmeyen ek hizmet.', nights, lines: [], total: 0 };
  const roomTotal = Math.round(nights * price * 100) / 100;
  const lines = ids.map(id => {
    const e = allowed.get(id);
    const multiplier = e.unit === 'guestNight' ? count * nights : 1;
    return { ...e, quantity: multiplier, total: Math.round(e.price * multiplier * 100) / 100 };
  });
  const extrasTotal = Math.round(lines.reduce((sum, line) => sum + line.total, 0) * 100) / 100;
  return { valid: true, message: '', nights, guests: count, roomTotal, extrasTotal, lines, total: Math.round((roomTotal + extrasTotal) * 100) / 100 };
}
export const formatTRY = value => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(value);
