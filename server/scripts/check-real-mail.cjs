"use strict";
const { verifySmtp, deliverMail } = require("../services/mailDelivery");
(async () => {
  await verifySmtp();
  const [to] = String(process.env.NOVA_MAIL_ALLOWED_TO || process.env.NOVA_SMTP_USER).split(",");
  await deliverMail({
    to,
    subject: "NOVA STAY | E-posta bağlantısı testi",
    text: "Merhaba,\n\nNOVA STAY gerçek e-posta gönderim testi başarılı. Bu ileti yalnızca geliştirme ortamı bağlantı kontrolü içindir.\n\nNOVA STAY"
  }, { label: "Baglanti testi" });
  console.log("SMTP kabul edildi. Posta kutunuzu ve spam klasorunu kontrol edin.");
})().catch(() => {
  console.error("SMTP testi basarisiz. Gmail adresi, 2 adimli dogrulama, uygulama sifresi ve internet baglantisini kontrol edin. Hicbir kimlik bilgisi yazdirilmadi.");
  process.exitCode = 1;
});
