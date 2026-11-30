import { useEffect, useState } from "react";
import "./MyReservations.css";

const API_URL = "http://localhost:3001";

function trDate(iso) {
  if (!iso) return "-";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("tr-TR", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
}

const statuses = {
  pending: { text: "Onay bekliyor", className: "pending" },
  confirmed: { text: "Onaylandı", className: "confirmed" },
  cancelled: { text: "İptal edildi", className: "cancelled" }
};

export default function MyReservations({ session, onBack, onSessionExpired }) {
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [reload, setReload] = useState(0);
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  // Tarih dogrudan PostgreSQL DATE alanindan gelir; yerel gun ile kiyasla.
  const today = (() => {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")].join("-");
  })();

  async function cancelReservation(id) {
    if (cancellingId !== null) return;
    setActionError("");
    setNotice("");
    setCancellingId(id);
    try {
      const response = await fetch(`${API_URL}/api/customer/reservations/${id}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.token}` }
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Rezervasyon iptal edilemedi.");
      setReservations((items) => items.map((item) =>
        item.id === id ? { ...item, status: "cancelled" } : item
      ));
      setConfirmCancelId(null);
      setNotice(`#${id} numaralı rezervasyon iptal edildi.`);
    } catch (err) {
      setActionError(err.message || "Sunucuyla bağlantı kurulamadı.");
      setReload((value) => value + 1);
    } finally {
      setCancellingId(null);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${API_URL}/api/customer/reservations`, {
          headers: { Authorization: `Bearer ${session.token}` },
          signal: controller.signal
        });
        if (response.status === 401) {
          onSessionExpired();
          return;
        }
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.reservations)) {
          throw new Error(data.message || "Rezervasyonlar yüklenemedi.");
        }
        setReservations(data.reservations);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message || "Sunucuya bağlanılamadı.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [session.token, reload, onSessionExpired]);

  return (
    <main className="ns-my-page">
      <div className="ns-my-shell">
        <header className="ns-my-header">
          <button className="ns-my-brand" type="button" onClick={onBack}>NOVA<span>STAY</span></button>
          <button className="ns-my-back" type="button" onClick={onBack}>← Ana sayfaya dön</button>
        </header>
        <section className="ns-my-hero">
          <div>
            <p className="ns-my-kicker">MÜŞTERİ HESABI</p>
            <h1>Rezervasyonlarım</h1>
            <p>Merhaba {session.user.fullName}. Konaklama planlarını buradan takip edebilirsin.</p>
          </div>
          <button type="button" onClick={() => setReload((x) => x + 1)} disabled={loading}>
            {loading ? "Yükleniyor..." : "↻ Yenile"}
          </button>
        </section>
        {loading && <p className="ns-my-state" role="status">Rezervasyonların yükleniyor...</p>}
        {error && <p className="ns-my-error" role="alert">{error}</p>}
        {actionError && <p className="ns-my-error" role="alert">{actionError}</p>}
        {notice && <p className="ns-my-notice" role="status">{notice}</p>}
        {!loading && !error && reservations.length === 0 && (
          <section className="ns-my-empty">
            <div className="ns-my-empty-icon">✦</div>
            <h2>Henüz rezervasyonun yok</h2>
            <p>Hesabına giriş yaparak oluşturduğun rezervasyonlar burada listelenecek. Eski misafir rezervasyonları otomatik bağlanmaz.</p>
            <button type="button" onClick={onBack}>Odalara göz at →</button>
          </section>
        )}
        {!loading && !error && reservations.length > 0 && (
          <section className="ns-my-list" aria-label="Kendi rezervasyonlarım">
            <p className="ns-my-count">{reservations.length} rezervasyon bulundu</p>
            {reservations.map((item) => {
              const isOpen = selectedId === item.id;
              const status = statuses[item.status] || { text: item.status, className: "pending" };
              const checkInDate = typeof item.checkIn === "string"
                ? item.checkIn.slice(0, 10) : "";
              const canCancel = ["pending", "confirmed"].includes(item.status)
                && checkInDate > today;
              return (
                <article className="ns-my-card" key={item.id}>
                  <div className="ns-my-card-main">
                    <div>
                      <p className="ns-my-id">REZERVASYON #{item.id}</p>
                      <h2>{item.roomType}</h2>
                      <p className="ns-my-dates">{trDate(item.checkIn)} — {trDate(item.checkOut)}</p>
                    </div>
                    <div className="ns-my-right">
                      <span className={`ns-my-status ${status.className}`}>{status.text}</span>
                      <strong>{Number(item.totalPrice).toLocaleString("tr-TR")} TL</strong>
                    </div>
                  </div>
                  <div className="ns-my-card-bottom">
                    <span>Oda {item.roomNumber}</span>
                    <button type="button" aria-expanded={isOpen} onClick={() => setSelectedId(isOpen ? null : item.id)}>
                      {isOpen ? "Detayı gizle ↑" : "Detayı göster ↓"}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="ns-my-details">
                      <p><span>Rezervasyon numarası</span><strong>#{item.id}</strong></p>
                      <p><span>Giriş tarihi</span><strong>{trDate(item.checkIn)}</strong></p>
                      <p><span>Çıkış tarihi</span><strong>{trDate(item.checkOut)}</strong></p>
                      <p><span>Oda numarası</span><strong>{item.roomNumber}</strong></p>
                      <p><span>Rezervasyon durumu</span><strong>{status.text}</strong></p>
                      <p><span>Toplam tutar</span><strong>{Number(item.totalPrice).toLocaleString("tr-TR")} TL</strong></p>
                      {canCancel && (
                        <div className="ns-my-cancel-actions">
                          {confirmCancelId !== item.id ? (
                            <button type="button" className="ns-my-cancel-button"
                              disabled={cancellingId !== null}
                              onClick={() => { setConfirmCancelId(item.id); setActionError(""); setNotice(""); }}>
                              Rezervasyonu iptal et
                            </button>
                          ) : (
                            <div className="ns-my-confirm-cancel">
                              <p>Bu rezervasyonu iptal etmek istediğine emin misin? Bu işlem geri alınamaz.</p>
                              <div className="ns-my-confirm-buttons">
                                <button type="button" className="ns-my-cancel-button"
                                  disabled={cancellingId !== null}
                                  onClick={() => cancelReservation(item.id)}>
                                  {cancellingId === item.id ? "İptal ediliyor..." : "Evet, iptal et"}
                                </button>
                                <button type="button" className="ns-my-keep-button"
                                  disabled={cancellingId !== null}
                                  onClick={() => setConfirmCancelId(null)}>Vazgeç</button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      {item.status === "cancelled" && (
                        <p className="ns-my-cancel-hint">Bu rezervasyon iptal edilmiştir.</p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
