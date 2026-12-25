"use strict";

// One transport for all local demo notifications. No SMTP secrets in source or client.
// Public production remains disabled until a separate deployment/security review.
function createMailService(env = process.env, getNodemailer = () => require("nodemailer"), logger = console) {
  let liveTransport;
  let windowStart = 0;
  let sends = 0;
  function getMailMode() {
    if (env.NODE_ENV === "production") return "off";
    const configured = env.NOVA_MAIL_MODE || "ethereal";
    if (!["smtp", "ethereal", "off"].includes(configured)) throw new Error("NOVA_MAIL_MODE gecersiz.");
    return configured;
  }
  function address(value) {
    const a = String(value || "").trim().toLowerCase();
    if (a.length > 254 || !/^[^\s@,;<>":()\\]+@[^\s@,;<>":()\\]+\.[^\s@,;<>":()\\]+$/.test(a)) {
      throw new Error("Gecersiz e-posta adresi.");
    }
    return a;
  }
  function smtpSettings() {
    const user = address(env.NOVA_SMTP_USER);
    const pass = String(env.NOVA_SMTP_PASS || "").replace(/\s/g, "");
    if (!/^[a-zA-Z0-9]{16}$/.test(pass)) throw new Error("Gmail uygulama sifresi eksik veya gecersiz.");
    const allowed = new Set(String(env.NOVA_MAIL_ALLOWED_TO || user).split(",").map(address));
    return { user, pass, allowed };
  }
  function getLiveTransport(settings) {
    if (!liveTransport) {
      liveTransport = getNodemailer().createTransport({
        host: "smtp.gmail.com", port: 465, secure: true,
        auth: { user: settings.user, pass: settings.pass },
        tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
      });
    }
    return liveTransport;
  }
  async function verifySmtp() {
    if (getMailMode() !== "smtp") throw new Error("SMTP modu etkin degil.");
    await getLiveTransport(smtpSettings()).verify();
  }
  async function deliverMail(message, context = {}) {
    const mode = getMailMode();
    if (mode === "off") throw new Error("E-posta gonderimi bu ortamda kapali.");
    const recipient = address(message.to);
    const nm = getNodemailer();
    let transporter;
    let sender;
    if (mode === "smtp") {
      const settings = smtpSettings();
      // Local demonstration only. Do not send to arbitrary public booking input.
      if (!settings.allowed.has(recipient)) throw new Error("Bu adres yerel SMTP izin listesinde degil.");
      const now = Date.now();
      if (now - windowStart >= 600000) { windowStart = now; sends = 0; }
      if (sends >= 30) throw new Error("Yerel e-posta gonderim limiti doldu.");
      sends++;
      transporter = getLiveTransport(settings);
      sender = { name: "NOVA STAY", address: settings.user };
    } else {
      const account = await nm.createTestAccount();
      transporter = nm.createTransport({
        host: account.smtp.host, port: account.smtp.port, secure: account.smtp.secure,
        auth: { user: account.user, pass: account.pass },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
      });
      sender = { name: "NOVA STAY Test", address: "noreply@novastay.example" };
    }
    // Whitelist message fields: never take sender or mail envelope from the client.
    let info;
    try {
      info = await transporter.sendMail({
        from: sender, to: [{ address: recipient }], subject: message.subject,
        text: message.text, ...(message.html ? { html: message.html } : {})
      });
    } catch {
      throw new Error("E-posta gonderim sunucusu islemi tamamlayamadi.");
    }
    if (!Array.isArray(info.accepted) || info.accepted.length !== 1 || (info.rejected || []).length) {
      throw new Error("E-posta gonderim sunucusu aliciyi kabul etmedi.");
    }
    if (mode === "ethereal") {
      logger.log("[NOVA STAY TEST] " + String(context.label || "E-posta") + " onizleme:", nm.getTestMessageUrl(info));
    } else {
      // No recipient, token, code, URL, password, or SMTP response in logs.
      logger.log("[NOVA STAY SMTP] " + String(context.label || "E-posta") + " gonderim sunucusuna iletildi.");
    }
    return mode;
  }
  return { getMailMode, verifySmtp, deliverMail };
}
module.exports = { createMailService, ...createMailService() };
