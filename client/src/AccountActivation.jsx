import { useEffect, useState } from "react";
import "./AccountActivation.css";

const API = "http://localhost:3001";

export default function AccountActivation({ token, onActivated, onBack }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API}/api/account-activation/inspect/${encodeURIComponent(token)}`, {
      signal: controller.signal,
      cache: "no-store"
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Bağlantı açılamadı.");
        return data;
      })
      .then(setDetails)
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!details.existingAccount && password !== confirmPassword) {
      setError("Şifreler eşleşmiyor.");
      return;
    }
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/api/account-activation/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "İşlem tamamlanamadı.");
      onActivated({ token: data.token, user: data.user });
    } catch (err) { setError(err.message || "Sunucuyla bağlantı kurulamadı."); }
    finally { setBusy(false); }
  }

  return (
    <main className="ns-activation-page">
      <section className="ns-activation-card">
        <span className="ns-activation-logo">NOVA<span>STAY</span></span>
        <p className="ns-activation-eyebrow">GÜVENLİ HESAP ERİŞİMİ</p>
        {loading && <p role="status">Bağlantınız kontrol ediliyor…</p>}
        {!loading && details && (
          <>
            <h1>{details.existingAccount ? "Rezervasyonunuzu hesabınıza ekleyin" : "Hesabınızı etkinleştirin"}</h1>
            <p>Rezervasyon <strong>#{details.reservationId}</strong> için son bir adım kaldı.</p>
            <p>{details.existingAccount
              ? "Bu e-posta adresiyle mevcut bir NOVA STAY hesabı var. Hesap şifrenizi girerek rezervasyonunuzu güvenle bağlayın."
              : "Yeni hesabınızın şifresini belirleyin. Rezervasyonunuz otomatik hesabınıza eklenecek."}</p>
            <form onSubmit={submit}>
              <label htmlFor="ns-activation-password">{details.existingAccount ? "Hesap şifreniz" : "Yeni şifre (en az 8 karakter)"}</label>
              <input id="ns-activation-password" type="password" minLength={8} maxLength={72} required autoComplete={details.existingAccount ? "current-password" : "new-password"}
                value={password} onChange={(e) => setPassword(e.target.value)} />
              {!details.existingAccount && (
                <>
                  <label htmlFor="ns-activation-repeat">Yeni şifreyi tekrar girin</label>
                  <input id="ns-activation-repeat" type="password" minLength={8} maxLength={72} required autoComplete="new-password"
                    value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                </>
              )}
              <button type="submit" disabled={busy}>{busy ? "Kaydediliyor…" : details.existingAccount ? "Rezervasyonu hesabıma ekle" : "Hesabı oluştur ve rezervasyonumu gör"}</button>
            </form>
          </>
        )}
        {error && <p className="ns-activation-error" role="alert">{error}</p>}
        <button type="button" className="ns-activation-back" onClick={onBack}>Ana sayfaya dön</button>
        <small>Etkinleştirme bağlantınızı ve hesabınızın şifresini kimseyle paylaşmayın.</small>
      </section>
    </main>
  );
}
