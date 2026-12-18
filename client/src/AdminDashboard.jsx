import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import "./AdminDashboard.css";

const API_URL = "http://localhost:3001";

const formatMoney = (value) =>
  Number(value ?? 0).toLocaleString("tr-TR", {
    style: "currency", currency: "TRY", maximumFractionDigits: 0
  });

function formatDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" });
}

const statusText = { pending: "Onay bekliyor", confirmed: "Onaylandı", cancelled: "İptal edildi" };
const checkinText = {
  requested: "Talep bekliyor",
  approved: "Talep onaylandı",
  checked_in: "Giriş yapıldı",
  checked_out: "Çıkış tamamlandı"
};
async function request(path, token, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || `Sunucu hatası (HTTP ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export default function AdminDashboard({ onBack }) {
  // JWT yalnizca React state'inde bulunur; localStorage'a yazilmaz.
  const [token, setToken] = useState("");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState("");

  const [summary, setSummary] = useState(null);
  const [reservations, setReservations] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [detail, setDetail] = useState(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const audioContextRef = useRef(null);
  const toastCounterRef = useRef(0);
  const toastTimersRef = useRef(new Map());

  function dismissToast(id) {
    const timer = toastTimersRef.current.get(id);
    if (timer) clearTimeout(timer);
    toastTimersRef.current.delete(id);
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }

  function showToast(message, type = "info") {
    const id = ++toastCounterRef.current;
    setToasts((list) => [...list.slice(-2), { id, message, type }]);
    const timer = setTimeout(() => dismissToast(id), 6000);
    toastTimersRef.current.set(id, timer);
  }

  // Tarayicilar, kullanici tiklamadan ses calmaya izin vermeyebilir.
  // Ses yalnizca yoneticinin acikca etkinlestirmesiyle calisir.
  function playNotificationSound() {
    if (!soundEnabledRef.current || !audioContextRef.current) return;
    const context = audioContextRef.current;
    if (context.state !== "running") return;
    const begin = context.currentTime;
    try {
      [[784, 0], [1047, 0.16]].forEach(([frequency, offset]) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = begin + offset;
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.095, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.20);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.21);
      });
    } catch (err) {
      console.warn("Bildirim sesi calinamadi:", err);
    }
  }

  async function toggleNotificationSound() {
    if (soundEnabledRef.current) {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      return;
    }
    const AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) {
      showToast("Bu tarayici sesli bildirimi desteklemiyor.");
      return;
    }
    try {
      const context = audioContextRef.current || new AudioContextType();
      audioContextRef.current = context;
      await context.resume();
      if (context.state !== "running") throw new Error("Ses izni gerekiyor.");
      soundEnabledRef.current = true;
      setSoundEnabled(true);
      playNotificationSound(); // Sesi acinca kisa bir onizleme cal.
    } catch (err) {
      showToast("Ses baslatilamadi. Tarayici sekmesine tiklayip tekrar deneyin.");
    }
  }

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      audioContextRef.current?.close().catch(() => {});
    };
  }, []);


  // Socket.IO admin baglantisi: yeni rezervasyonlar sayfa yenilemeden gorunur.
  useEffect(() => {
    if (!token) {
      setSocketConnected(false);
      return undefined;
    }

    const socket = io(API_URL, { auth: { token } });
    socket.on("connect", () => setSocketConnected(true));
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", () => setSocketConnected(false));

    socket.on("reservation:created", (event) => {
      showToast(`Yeni rezervasyon #${event.reservationId} geldi!`, "created");
      playNotificationSound();
      setReloadVersion((v) => v + 1);
    });
    socket.on("reservation:updated", (event) => {
      showToast(`Rezervasyon #${event.reservationId} durumu değişti.`, "updated");
      setDetail((current) => current?.id === event.reservationId
        ? { ...current, status: event.status } : current);
      setReloadVersion((v) => v + 1);
    });
    socket.on("checkin:requested", (event) => {
      showToast(`Rezervasyon #${event.reservationId} için check-in talebi geldi.`, "updated");
      setReloadVersion((v) => v + 1);
    });
    socket.on("checkin:updated", (event) => {
      showToast(`Rezervasyon #${event.reservationId} check-in durumu güncellendi.`, "updated");
      setDetail((current) => current?.id === event.reservationId
        ? { ...current, checkinStatus: event.status } : current);
      setReloadVersion((v) => v + 1);
    });

    socket.on("reservation:deleted", (event) => {
      showToast(`Rezervasyon #${event.reservationId} silindi.`, "deleted");
      setDetail((current) => current?.id === event.reservationId ? null : current);
      setReloadVersion((v) => v + 1);
    });

    return () => socket.disconnect();
  }, [token]);

  function logOut(message = "") {
    soundEnabledRef.current = false;
    setSoundEnabled(false);
    setToasts([]);
    setToken("");
    setAdminName("");
    setPassword("");
    setDetail(null);
    setSummary(null);
    setReservations([]);
    setLoginError(message);
  }

  async function login(event) {
    event.preventDefault();
    setSigningIn(true);
    setLoginError("");
    try {
      const data = await request("/api/auth/login", "", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password })
      });
      if (data.user?.role !== "admin") {
        setLoginError("Bu hesap yönetici yetkisine sahip değil.");
        return;
      }
      setPassword("");
      setAdminName(data.user.fullName || data.user.email);
      setToken(data.token);
      setPage(1);
    } catch (err) {
      setLoginError(err.message || "Giriş başarısız.");
    } finally {
      setSigningIn(false);
    }
  }

  // Arama butonuna basinca filtre uygulanir; her aramada ilk sayfaya donulur.
  function applySearch(event) {
    event.preventDefault();
    setPage(1);
    setDetail(null);
    setSearchTerm(searchInput.trim());
  }

  function clearSearch() {
    setSearchInput("");
    setSearchTerm("");
    setPage(1);
    setDetail(null);
  }

  // Yalnizca yetkili JWT ile verileri getirir.
  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), status, search: searchTerm });

    Promise.all([
      request(`/api/admin/reservations?${params}`, token),
      request("/api/admin/summary", token)
    ]).then(([list, stats]) => {
      if (!active) return;
      setReservations(list.reservations || []);
      setTotal(list.total || 0);
      setTotalPages(list.totalPages || 0);
      setSummary(stats);
      if (list.totalPages && page > list.totalPages) {
        setPage(list.totalPages);
      }
    }).catch((err) => {
      if (!active) return;
      if ([401, 403].includes(err.status)) {
        logOut(err.message);
      } else {
        setError(err.message || "Rezervasyonlar yüklenemedi.");
      }
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [token, page, status, searchTerm, reloadVersion]);

  async function showDetail(id) {
    setError("");
    setNotice("");
    try {
      const data = await request(`/api/admin/reservations/${id}`, token);
      setDetail(data.reservation);
    } catch (err) {
      setError(err.message);
    }
  }

  async function changeStatus(nextStatus) {
    if (!detail || actionLoading) return;
    if (nextStatus === "cancelled" &&
        !window.confirm(`#${detail.id} numaralı rezervasyonu iptal etmek istiyor musunuz?`)) return;

    setActionLoading(true);
    setError("");
    setNotice("");
    try {
      const data = await request(`/api/admin/reservations/${detail.id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus })
      });
      setDetail((old) => old && { ...old, status: data.reservation.status });
      setNotice(`Rezervasyon #${detail.id}: ${statusText[nextStatus]}.`);
      setReloadVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  }
async function approveCheckin() {
  if (!detail || actionLoading) return;

  setActionLoading(true);
  setError("");
  setNotice("");

  try {
    const data = await request(
      `/api/admin/reservations/${detail.id}/checkin/approve`,
      token,
      { method: "PATCH" }
    );

    setDetail((old) => old ? {
      ...old,
      checkinStatus: data.checkin.status,
      arrivalTime: data.checkin.arrivalTime
    } : old);

    setNotice("Dijital check-in talebi onaylandı.");
    setReloadVersion((value) => value + 1);
  } catch (err) {
    setError(err.message);
  } finally {
    setActionLoading(false);
  }
}
  async function updateCheckin(action) {
    if (!detail || actionLoading) return;
    const reservationId = detail.id;
    const label = action === "checkin" ? "giriş" : "çıkış";
    if (!window.confirm(`#${reservationId} için ${label} işlemini onaylıyor musunuz?`)) return;
    setActionLoading(true);
    setError("");
    setNotice("");
    try {
      const data = await request(`/api/admin/reservations/${reservationId}/checkin`, token, {
        method: "PATCH",
        body: JSON.stringify({ action })
      });
      setDetail((old) => old?.id === reservationId ? {
        ...old,
        checkinStatus: data.checkin.status,
        arrivalTime: data.checkin.arrivalTime,
        checkedInAt: data.checkin.checkedInAt,
        checkedOutAt: data.checkin.checkedOutAt
      } : old);
      setNotice(`Rezervasyon #${reservationId}: ${checkinText[data.checkin.status]}.`);
      setReloadVersion((v) => v + 1);
    } catch (err) {
      setError(err.message || "Check-in işlemi başarısız.");
    } finally {
      setActionLoading(false);
    }
  }

  async function deleteReservation() {
    if (!detail || detail.status !== "cancelled" || actionLoading) return;
    if (!window.confirm(`#${detail.id} numaralı İPTAL EDİLMİŞ rezervasyonu kalıcı olarak silmek istiyor musunuz?`)) return;

    setActionLoading(true);
    setError("");
    setNotice("");
    try {
      await request(`/api/admin/reservations/${detail.id}`, token, { method: "DELETE" });
      setNotice(`Rezervasyon #${detail.id} silindi.`);
      setDetail(null);
      setReloadVersion((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div className="admin-brand">NOVA<span>STAY</span><small>YÖNETİM</small></div>
        <div className="admin-header-actions">
          {token && <button type="button" className="admin-link-button" onClick={() => logOut()}>Çıkış Yap</button>}
          <button type="button" className="admin-link-button" onClick={onBack}>← Otel Sitesine Dön</button>
        </div>
      </header>

      {token && toasts.length > 0 && (
        <div className="admin-toast-stack" aria-label="Canlı rezervasyon bildirimleri" aria-live="polite">
          {toasts.map((toast) => (
            <div className={`admin-toast admin-toast-${toast.type}`} key={toast.id} role="status">
              <span className="admin-toast-icon" aria-hidden="true">{toast.type === "created" ? "🔔" : "ℹ️"}</span>
              <div className="admin-toast-text">
                <strong>{toast.type === "created" ? "Yeni Rezervasyon" : "Rezervasyon Güncellemesi"}</strong>
                <span>{toast.message}</span>
              </div>
              <button type="button" className="admin-toast-close" aria-label="Bildirimi kapat" onClick={() => dismissToast(toast.id)}>×</button>
            </div>
          ))}
        </div>
      )}

      {!token ? (
        <main className="admin-login-layout">
          <section className="admin-login-card" aria-labelledby="admin-login-title">
            <p className="admin-eyebrow">PERSONEL GİRİŞİ</p>
            <h1 id="admin-login-title">Yönetici Paneli</h1>
            <p>Rezervasyonları yönetmek için yönetici hesabınızla giriş yapın.</p>
            <form onSubmit={login} className="admin-login-form">
              <label htmlFor="admin-email">E-posta</label>
              <input id="admin-email" type="email" autoComplete="username" value={email}
                onChange={(event) => setEmail(event.target.value)} required placeholder="yonetici@ornek.com" />
              <label htmlFor="admin-password">Şifre</label>
              <input id="admin-password" type="password" autoComplete="current-password" value={password}
                onChange={(event) => setPassword(event.target.value)} required />
              {loginError && <p role="alert" className="admin-error">{loginError}</p>}
              <button className="admin-primary" type="submit" disabled={signingIn}>
                {signingIn ? "Giriş yapılıyor..." : "Giriş Yap"}
              </button>
            </form>
            <p className="admin-security-note">Yalnızca <strong>admin</strong> rolündeki kullanıcılar erişebilir. Oturum anahtarı tarayıcıda kalıcı saklanmaz.</p>
          </section>
        </main>
      ) : (
        <main className="admin-main">
          <div className="admin-intro">
            <div>
              <p className="admin-eyebrow">NOVA STAY / PANEL</p>
              <h1>Rezervasyon Yönetimi</h1>
              <p>Hoş geldiniz, {adminName}. Rezervasyonları buradan takip edebilirsiniz.</p>
            </div>
            <button type="button" className="admin-outline" onClick={() => setReloadVersion((x) => x + 1)}>
              Listeyi Yenile
            </button>
          </div>

          <div className="admin-live-toolbar">
            <p className={socketConnected ? "admin-live admin-live-on" : "admin-live"} role="status">
              {socketConnected ? "● Canlı bildirim bağlı" : "○ Canlı bildirim bağlantısı bekleniyor"}
            </p>
            <button type="button" className="admin-sound-button" aria-pressed={soundEnabled} onClick={toggleNotificationSound}>
              {soundEnabled ? "🔊 Bildirim sesi açık · Kapat" : "🔇 Bildirim sesini aç"}
            </button>
          </div>
          <div className="admin-stats" aria-label="Rezervasyon istatistikleri">
            <div className="admin-stat"><span>Toplam rezervasyon</span><strong>{summary?.total ?? "—"}</strong></div>
            <div className="admin-stat"><span>Onay bekleyen</span><strong>{summary?.pending ?? "—"}</strong></div>
            <div className="admin-stat"><span>Onaylanan</span><strong>{summary?.confirmed ?? "—"}</strong></div>
            <div className="admin-stat"><span>İptal edilen</span><strong>{summary?.cancelled ?? "—"}</strong></div>
          </div>

          {notice && <p className="admin-notice" role="status">{notice}</p>}
          {error && <p className="admin-error" role="alert">{error}</p>}

          <section className="admin-panel" aria-labelledby="admin-list-title">
            <div className="admin-panel-head">
              <div>
                <h2 id="admin-list-title">Rezervasyon Listesi</h2>
                <p>{total} kayıt bulundu · Sayfa {page}{searchTerm ? ` · Arama: “${searchTerm}”` : ""}</p>
              </div>
            </div>
            <div className="admin-toolbar">
              <form className="admin-search-form" role="search" onSubmit={applySearch}>
                <label htmlFor="admin-reservation-search">Misafir, e-posta veya rezervasyon no</label>
                <div className="admin-search-controls">
                  <input
                    id="admin-reservation-search"
                    type="search"
                    placeholder="Örn. Zeynep, @gmail.com veya #4"
                    maxLength={100}
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                  />
                  <button type="submit" className="admin-primary">Ara</button>
                  <button type="button" className="admin-outline"
                    onClick={clearSearch} disabled={!searchInput && !searchTerm}>
                    Temizle
                  </button>
                </div>
              </form>
              <label className="admin-filter">Durum filtresi
                <select value={status} onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                  setDetail(null);
                }}>
                  <option value="all">Tümü</option>
                  <option value="pending">Onay bekleyen</option>
                  <option value="confirmed">Onaylanan</option>
                  <option value="cancelled">İptal edilen</option>
                </select>
              </label>
            </div>
            {loading ? <p className="admin-empty">Rezervasyonlar yükleniyor...</p> : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr><th>No</th><th>Misafir</th><th>Oda</th><th>Konaklama</th><th>Tutar</th><th>Durum</th><th>İşlem</th></tr></thead>
                  <tbody>
                    {reservations.map((item) => (
                      <tr key={item.id}>
                        <td>#{item.id}</td>
                        <td><strong>{item.guestName}</strong><small>{item.guestEmail}</small></td>
                        <td>{item.roomType}<small>Oda {item.roomNumber}</small></td>
                        <td>{formatDate(item.checkIn)}<small>{formatDate(item.checkOut)} çıkış</small></td>
                        <td>{formatMoney(item.totalPrice)}</td>
                        <td><span className={`admin-status admin-status-${item.status}`}>{statusText[item.status] ?? item.status}</span>
                          {item.checkinStatus && <small>Check-in: {checkinText[item.checkinStatus] || item.checkinStatus}</small>}</td>
                        <td><button type="button" className="admin-details-button" onClick={() => showDetail(item.id)}>Detay</button></td>
                      </tr>
                    ))}
                    {reservations.length === 0 && <tr><td colSpan={7} className="admin-empty">Arama ve filtre kriterlerinize uygun rezervasyon bulunamadı.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
            <div className="admin-pagination">
              <button type="button" className="admin-outline" disabled={page <= 1 || loading} onClick={() => setPage((x) => x - 1)}>← Önceki</button>
              <span>Sayfa {page} / {Math.max(totalPages, 1)}</span>
              <button type="button" className="admin-outline" disabled={page >= totalPages || loading} onClick={() => setPage((x) => x + 1)}>Sonraki →</button>
            </div>
          </section>

          {detail && <section className="admin-panel admin-detail" aria-labelledby="admin-detail-title">
            <div className="admin-panel-head">
              <div><p className="admin-eyebrow">REZERVASYON DETAYI</p><h2 id="admin-detail-title">#{detail.id} · {detail.guestName}</h2></div>
              <button type="button" className="admin-outline" onClick={() => setDetail(null)}>Kapat</button>
            </div>
            <div className="admin-detail-grid">
              <p><span>E-posta</span><strong>{detail.guestEmail}</strong></p>
              <p><span>Telefon</span><strong>{detail.guestPhone || "Belirtilmedi"}</strong></p>
              <p><span>Oda</span><strong>{detail.roomType} · {detail.roomNumber}</strong></p>
              <p><span>Giriş / Çıkış</span><strong>{formatDate(detail.checkIn)} – {formatDate(detail.checkOut)}</strong></p>
              <p><span>Toplam</span><strong>{formatMoney(detail.totalPrice)}</strong></p>
              <p><span>Durum</span><strong>{statusText[detail.status] || detail.status}</strong></p>
              <p><span>Dijital check-in</span><strong>{checkinText[detail.checkinStatus] || "Talep yok"}</strong></p>
              {detail.arrivalTime && <p><span>Tahmini varış saati</span><strong>{detail.arrivalTime}</strong></p>}
              {detail.checkedInAt && <p><span>Gerçek giriş</span><strong>{new Date(detail.checkedInAt).toLocaleString("tr-TR")}</strong></p>}
              {detail.checkedOutAt && <p><span>Gerçek çıkış</span><strong>{new Date(detail.checkedOutAt).toLocaleString("tr-TR")}</strong></p>}
            </div>
            <div className="admin-detail-actions">
  {detail.status === "pending" && (
    <button
      type="button"
      className="admin-primary"
      disabled={actionLoading}
      onClick={() => changeStatus("confirmed")}
    >
      Rezervasyonu Onayla
    </button>
  )}

  {detail.status === "confirmed" &&
    detail.checkinStatus === "requested" && (
      <button
        type="button"
        className="admin-primary"
        disabled={actionLoading}
        onClick={approveCheckin}
      >
        Talebi Onayla
      </button>
    )}

  {detail.status === "confirmed" &&
    detail.checkinStatus === "approved" && (
      <button
        type="button"
        className="admin-primary"
        disabled={actionLoading}
        onClick={() => updateCheckin("checkin")}
      >
        Girişi Onayla
      </button>
    )}

  {detail.status === "confirmed" &&
    detail.checkinStatus === "checked_in" && (
      <button
        type="button"
        className="admin-primary"
        disabled={actionLoading}
        onClick={() => updateCheckin("checkout")}
      >
        Çıkışı Tamamla
      </button>
    )}

  {detail.status !== "cancelled" &&
    !["checked_in", "checked_out"].includes(detail.checkinStatus) && (
      <button
        type="button"
        className="admin-outline admin-danger"
        disabled={actionLoading}
        onClick={() => changeStatus("cancelled")}
      >
        Rezervasyonu İptal Et
      </button>
    )}

  {detail.status === "cancelled" && (
    <button
      type="button"
      className="admin-outline admin-danger"
      disabled={actionLoading}
      onClick={deleteReservation}
    >
      İptal Edilmiş Kaydı Sil
    </button>
  )}
</div>
          </section>}
        </main>
      )}
    </div>
  );
}
