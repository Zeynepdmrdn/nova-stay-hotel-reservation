import { useState } from "react";
import "./GuestReservationClaim.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

async function readResponse(response) {
  return response.json().catch(() => ({}));
}

export default function GuestReservationClaim({ session, onClaimed, onSessionExpired }) {
  const [expanded, setExpanded] = useState(false);
  const [reservationNumber, setReservationNumber] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState("request");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const localTestMode = import.meta.env.DEV;

  const bookingId = () => {
    const trimmed = reservationNumber.trim();
    if (!/^[1-9][0-9]*$/.test(trimmed)) return null;
    const id = Number(trimmed);
    return Number.isSafeInteger(id) && id <= 2147483647 ? id : null;
  };

  async function requestCode(event) {
    event.preventDefault();
    if (busy) return;
    const reservationId = bookingId();
    if (!reservationId) {
      setError("Rezervasyon numaranı yalnızca rakamlarla yaz (ör. 16).");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/customer/reservation-claims/request`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ reservationId })
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const body = await readResponse(response);
      if (!response.ok) throw new Error(body.message || "Kod talebi oluşturulamadı.");
      setStep("verify");
      setCode("");
      setMessage(body.deliveryMode === "smtp"
        ? "Doğrulama e-postanız gönderildi. E-posta kutunuzdaki 6 haneli kodu 10 dakika içinde girin. Gerekirse spam klasörünü kontrol edin."
        : "Doğrulama kodunuz hazır. Test e-postasındaki 6 haneli kodu 10 dakika içinde girin. Demo: önizleme bağlantısı sunucu terminalindedir; gerçek gönderim yapılmaz.");
    } catch (err) {
      setError(err.message || "Bağlantı kurulamadı. Sunucunun çalıştığını kontrol et.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event) {
    event.preventDefault();
    if (busy) return;
    const reservationId = bookingId();
    const trimmedCode = code.trim();
    if (!reservationId || !/^\d{6}$/.test(trimmedCode)) {
      setError("Rezervasyon numarası ve 6 haneli doğrulama kodunu kontrol et.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/customer/reservation-claims/verify`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ reservationId, code: trimmedCode })
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const body = await readResponse(response);
      if (!response.ok) throw new Error(body.message || "Doğrulama tamamlanamadı.");
      setStep("done");
      setCode("");
      setMessage(`#${reservationId} numaralı rezervasyon hesabına eklendi. Rezervasyon listen yenileniyor.`);
      onClaimed();
    } catch (err) {
      setError(err.message || "Kod doğrulanamadı. Tekrar dene.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="nsc-card" aria-labelledby="nsc-title">
      <div className="nsc-header">
        <div>
          <span className="nsc-eyebrow">REZERVASYON YARDIMI</span>
          <h2 id="nsc-title">Misafir rezervasyonun listede yok mu?</h2>
          <p>
            Hesap açmadan yaptığın rezervasyonlar otomatik olarak hesabına eklenmez.
            Rezervasyon numaranı doğrulayarak onları burada görüntüleyip yönetebilirsin.
          </p>
        </div>
        {localTestMode && (
          <button
            type="button"
            className="nsc-toggle"
            aria-expanded={expanded}
            aria-controls="nsc-claim-panel"
            onClick={() => {
              setExpanded((value) => !value);
              setError("");
            }}
          >
            {expanded ? "Kapat" : "Misafir rezervasyonumu ekle"}
          </button>
        )}
      </div>

      {!localTestMode ? (
        <p className="nsc-limited" role="status">
          Misafir rezervasyonunu hesaba bağlama işlemi bu sürümde henüz kullanıma açık değil.
          Rezervasyon onay numaranı sakla; doğrulama hizmeti etkinleşmeden hesabına otomatik aktarım yapılmaz.
        </p>
      ) : (
        <p className="nsc-footnote">Doğrulama kodu, bu rezervasyon için kayıtlı e-posta adresi üzerinden iletilir. Demo gönderim modu kullanıldığında ekranda ayrıca belirtilir.</p>
      )}

      {expanded && localTestMode && (
        <div id="nsc-claim-panel" className="nsc-panel">
          <ol className="nsc-steps">
            <li>Rezervasyon onayında gördüğün numarayı gir (ör. <strong>#16</strong>).</li>
            <li>Rezervasyon e-postası ile giriş yaptığın hesabın e-postası aynı olmalı.</li>
            <li>E-postandaki 6 haneli kodu doğrula; rezervasyonun listeye eklensin.</li>
          </ol>
          <p className="nsc-account">Giriş yaptığın hesap: <strong>{session.user?.email || "E-posta görüntülenemiyor"}</strong></p>

          {step === "request" && (
            <form className="nsc-form" onSubmit={requestCode}>
              <label htmlFor="nsc-reservation-id">Rezervasyon numarası</label>
              <div className="nsc-controls">
                <input
                  id="nsc-reservation-id"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="Örn. 16"
                  maxLength={10}
                  value={reservationNumber}
                  onChange={(event) => { setReservationNumber(event.target.value); setError(""); }}
                  required
                  disabled={busy}
                />
                <button className="nsc-primary" type="submit" disabled={busy}>
                  {busy ? "Kod hazırlanıyor…" : "Doğrulama kodu iste"}
                </button>
              </div>
            </form>
          )}

          {step === "verify" && (
            <form className="nsc-form" onSubmit={verifyCode}>
              <p className="nsc-booking">Rezervasyon: <strong>#{reservationNumber}</strong></p>
              <label htmlFor="nsc-code">6 haneli doğrulama kodu</label>
              <div className="nsc-controls">
                <input
                  id="nsc-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={code}
                  onChange={(event) => { setCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
                  required
                  disabled={busy}
                />
                <button className="nsc-primary" type="submit" disabled={busy}>
                  {busy ? "Doğrulanıyor…" : "Kodu doğrula ve ekle"}
                </button>
              </div>
              <button className="nsc-text-button" type="button" disabled={busy} onClick={() => {
                setStep("request"); setCode(""); setError(""); setMessage("");
              }}>
                Kodu alamadım / yeniden denemek istiyorum
              </button>
              <p className="nsc-tip">Yeni kod istemeden önce 60 saniye beklemen gerekebilir.</p>
            </form>
          )}

          {step === "done" && (
            <button className="nsc-text-button" type="button" onClick={() => {
              setStep("request"); setReservationNumber(""); setMessage("");
            }}>
              Başka bir rezervasyon daha ekle
            </button>
          )}

          {message && <p className="nsc-message" role="status" aria-live="polite">{message}</p>}
          {error && <p className="nsc-error" role="alert">{error}</p>}
          <p className="nsc-tip">
            Başka e-posta ile rezervasyon yaptıysan bu işlem yapılamaz.
            Güvenliğin için rezervasyon yalnızca numara veya e-posta benzerliğiyle hesaba bağlanmaz.
          </p>
        </div>
      )}
    </section>
  );
}
