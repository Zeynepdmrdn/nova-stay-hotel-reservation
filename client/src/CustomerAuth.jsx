import { useState } from "react";
import "./CustomerAuth.css";

const API_URL = "http://localhost:3001";

async function authRequest(path, payload, token) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: payload ? "POST" : "GET",
      headers: {
        ...(payload ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(payload ? { body: JSON.stringify(payload) } : {})
    });
  } catch {
    throw new Error("Sunucuya ulaşılamadı. Express ve PostgreSQL'in çalıştığını kontrol et.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `İşlem başarısız (HTTP ${response.status}).`);
  }
  return data;
}

export default function CustomerAuth({ onBack, onLoggedIn }) {
  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function changeMode(nextMode) {
    if (busy || mode === nextMode) return;
    setMode(nextMode);
    setPassword("");
    setConfirmPassword("");
    setError("");
    setNotice("");
    setShowPassword(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");

    const cleanedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setError("Geçerli bir e-posta adresi gir.");
      return;
    }
    if (mode === "register") {
      if (fullName.trim().length < 2) {
        setError("Ad soyad en az 2 karakter olmalı.");
        return;
      }
      if (password.length < 8) {
        setError("Şifren en az 8 karakter olmalı.");
        return;
      }
      if (new TextEncoder().encode(password).length > 72) {
        setError("Şifre en fazla 72 bayt olabilir.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Şifreler eşleşmiyor.");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "register") {
        await authRequest("/api/auth/register", {
          fullName: fullName.trim(),
          email: cleanedEmail,
          password
        });
        setMode("login");
        setPassword("");
        setConfirmPassword("");
        setNotice("Hesabın oluşturuldu! Şimdi şifrenle giriş yapabilirsin.");
        return;
      }

      const login = await authRequest("/api/auth/login", {
        email: cleanedEmail,
        password
      });
      if (!login.token || !login.user) {
        throw new Error("Giriş yanıtında kullanıcı bilgileri bulunamadı.");
      }
      const profile = await authRequest("/api/auth/me", null, login.token);
      if (!profile.user || profile.user.id !== login.user.id) {
        throw new Error("Oturum doğrulanamadı.");
      }
      setPassword("");
      onLoggedIn({ token: login.token, user: profile.user });
    } catch (err) {
      setError(err.message || "Beklenmeyen bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ns-auth-page">
      <div className="ns-auth-shell">
        <header className="ns-auth-header">
          <button type="button" className="ns-auth-brand" onClick={onBack} aria-label="NOVA STAY ana sayfası">
            NOVA<span>STAY</span>
          </button>
          <button type="button" className="ns-auth-back" onClick={onBack}>
            ← Ana sayfaya dön
          </button>
        </header>

        <div className="ns-auth-layout">
          <aside className="ns-auth-intro" aria-label="NOVA STAY üyelik bilgileri">
            <span className="ns-auth-eyebrow">NOVA STAY HOTEL</span>
            <h1>Konaklamanın güzel tarafı, <em>burada başlar.</em></h1>
            <p>Hesabını oluştur, güvenli şekilde giriş yap ve konaklama deneyimini tek yerden yönetmeye hazırlan.</p>
            <div className="ns-auth-intro-notes">
              <span><b>01</b> Güvenli hesap oluşturma</span>
              <span><b>02</b> Şifreli oturum açma</span>
              <span><b>03</b> Sana özel rezervasyon deneyimi</span>
            </div>
            <p className="ns-auth-coming">Giriş yaptıktan sonra rezervasyonlarını hesabından takip edebilirsin.</p>
          </aside>

          <section className="ns-auth-panel" aria-label={mode === "login" ? "Müşteri girişi" : "Müşteri kaydı"}>
            <div className="ns-auth-switch" role="group" aria-label="İşlem seçimi">
              <button type="button" className={mode === "login" ? "active" : ""} onClick={() => changeMode("login")} aria-pressed={mode === "login"}>Giriş Yap</button>
              <button type="button" className={mode === "register" ? "active" : ""} onClick={() => changeMode("register")} aria-pressed={mode === "register"}>Kayıt Ol</button>
            </div>

            <span className="ns-auth-small-title">MÜŞTERİ HESABI</span>
            <h2>{mode === "login" ? "Tekrar hoş geldin" : "Aramıza hoş geldin"}</h2>
            <p className="ns-auth-description">{mode === "login" ? "Hesabına giriş yapmak için bilgilerini doldur." : "Birkaç bilgiyle NOVA STAY hesabını oluştur."}</p>

            {notice && <p role="status" className="ns-auth-notice">{notice}</p>}
            {error && <p role="alert" className="ns-auth-error">{error}</p>}

            <form className="ns-auth-form" onSubmit={handleSubmit}>
              {mode === "register" && (
                <label className="ns-auth-field">
                  <span>Ad Soyad</span>
                  <input type="text" autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} required minLength={2} maxLength={150} placeholder="Adınız ve soyadınız" disabled={busy} />
                </label>
              )}
              <label className="ns-auth-field">
                <span>E-posta</span>
                <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={150} placeholder="ornek@email.com" disabled={busy} />
              </label>
              <label className="ns-auth-field">
                <span>Şifre</span>
                <div className="ns-auth-password-wrap">
                  <input type={showPassword ? "text" : "password"} autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} required minLength={mode === "register" ? 8 : undefined} placeholder={mode === "register" ? "En az 8 karakter" : "Şifreniz"} disabled={busy} />
                  <button type="button" onClick={() => setShowPassword(x => !x)} aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"} aria-pressed={showPassword} disabled={busy}>{showPassword ? "Gizle" : "Göster"}</button>
                </div>
              </label>
              {mode === "register" && (
                <label className="ns-auth-field">
                  <span>Şifre Tekrarı</span>
                  <input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required placeholder="Şifrenizi tekrar girin" disabled={busy} />
                </label>
              )}
              <button type="submit" className="ns-auth-submit" disabled={busy}>
                {busy ? "İşlem yapılıyor..." : mode === "login" ? "Hesabıma Giriş Yap" : "Hesap Oluştur"}
                {!busy && <span aria-hidden="true">→</span>}
              </button>
            </form>
            <p className="ns-auth-bottom">
              {mode === "login" ? "Henüz hesabın yok mu?" : "Zaten hesabın var mı?"}
              {" "}
              <button type="button" onClick={() => changeMode(mode === "login" ? "register" : "login")} disabled={busy}>
                {mode === "login" ? "Kayıt ol" : "Giriş yap"}
              </button>
            </p>
            <p className="ns-auth-privacy">Şifren bcrypt ile korunur. Oturumun bu sekmede tutulur; sayfa yenilendiğinde yeniden giriş yapman gerekir.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
