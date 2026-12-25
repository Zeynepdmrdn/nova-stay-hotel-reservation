"use strict";
const pool = require("../db");
const { getMailMode, deliverMail } = require("./mailDelivery");

const messages = {
  pending: ["Rezervasyon talebiniz alındı", "Rezervasyon talebiniz oluşturuldu ve otel onayı bekliyor."],
  confirmed: ["Rezervasyonunuz onaylandı", "Rezervasyonunuz otel tarafından onaylandı. Rezervasyonlarım ekranından ayrıntıları inceleyebilirsiniz."],
  cancelled: ["Rezervasyonunuz iptal edildi", "Rezervasyonunuz iptal edildi. Ayrıntılar için rezervasyon sayfanızı kontrol edebilirsiniz."],
  approved: ["Dijital check-in talebiniz onaylandı", "Varış saatinizi içeren dijital check-in talebiniz onaylandı."],
  checked_in: ["Otele girişiniz tamamlandı", "Otele giriş işleminiz tamamlandı. İyi konaklamalar dileriz."],
  checked_out: ["Otelden çıkışınız tamamlandı", "Çıkış işleminiz tamamlandı. NOVA STAY'i tercih ettiğiniz için teşekkür ederiz."]
};
async function sendReservationNotice(reservationId, event) {
  if (getMailMode() !== "smtp") return;
  if (!Number.isSafeInteger(reservationId) || reservationId <= 0 || !Object.hasOwn(messages, event)) return;
  const result = await pool.query(
    `SELECT b.id, b.status, g.email, ci.status AS checkin_status
     FROM reservations b JOIN guests g ON g.id = b.guest_id
     LEFT JOIN reservation_checkins ci ON ci.reservation_id = b.id
     WHERE b.id = $1`, [reservationId]);
  const row = result.rows[0];
  if (!row) return;
  if (["pending", "confirmed", "cancelled"].includes(event) ? row.status !== event : row.checkin_status !== event || row.status !== "confirmed") return;
  const [title, content] = messages[event];
  await deliverMail({
    to: row.email,
    subject: `NOVA STAY | #${reservationId} ${title}`,
    text: `Merhaba,\n\n${content}\nRezervasyon numaranız: #${reservationId}\n\nNOVA STAY\nBu mesaj yalnızca rezervasyon işleminizle ilgilidir.`
  }, { label: `#${reservationId} ${event}` });
}
// Notification failure never reverses committed booking/admin/customer actions.
function notifyReservation(reservationId, event) {
  void sendReservationNotice(reservationId, event).catch(() => {
    console.error("[NOVA STAY SMTP] Rezervasyon bildirimi gonderilemedi.");
  });
}
module.exports = { notifyReservation };
