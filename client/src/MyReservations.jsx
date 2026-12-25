import { useEffect, useState } from "react";
import GuestReservationClaim from "./GuestReservationClaim";
import "./MyReservations.css";
import "./ReservationManagement49.css";

const API_URL = "http://localhost:3001";

function trDate(iso) {
  if (!iso) return "-";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleDateString("tr-TR", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
}

const dateKey = (value) => typeof value === "string" ? value.slice(0, 10) : "";
const trMoney = (value) => Number(value || 0).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });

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
  const [editingId, setEditingId] = useState(null);
  const [newCheckIn, setNewCheckIn] = useState("");
  const [newCheckOut, setNewCheckOut] = useState("");
  const [preview, setPreview] = useState(null);
  const [dateBusy, setDateBusy] = useState(false);
  const [dateError, setDateError] = useState("");
  const [dateNotice, setDateNotice] = useState("");
  const [arrivalTimes, setArrivalTimes] = useState({});
  const [checkinBusyId, setCheckinBusyId] = useState(null);
  const [checkinError, setCheckinError] = useState("");
  const [claimReservationId, setClaimReservationId] = useState("");
  const [claimCode, setClaimCode] = useState("");
  const [claimRequested, setClaimRequested] = useState(false);
  const [claimBusy, setClaimBusy] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [claimNotice, setClaimNotice] = useState("");
  // Tarih dogrudan PostgreSQL DATE alanindan gelir; yerel gun ile kiyasla.
  const today = (() => {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")].join("-");
  })();

  function closeDateEditor() {
    setEditingId(null);
    setPreview(null);
    setDateError("");
    setDateNotice("");
  }

  function openDateEditor(item) {
    setEditingId(item.id);
    setNewCheckIn(dateKey(item.checkIn));
    setNewCheckOut(dateKey(item.checkOut));
    setPreview(null);
    setDateError("");
    setDateNotice("");
    setConfirmCancelId(null);
  }

  function validNewDates() {
    if (!newCheckIn || !newCheckOut || newCheckIn < today || newCheckOut <= newCheckIn) {
      setDateError("Geçerli bir giriş ve çıkış tarihi seçmelisin.");
      return false;
    }
    return true;
  }

  async function previewDates(event) {
    event.preventDefault();
    if (!editingId || !validNewDates() || dateBusy) return;
    setDateBusy(true);
    setPreview(null);
    setDateNotice("");
    setDateError("");
    try {
      const params = new URLSearchParams({ checkIn: newCheckIn, checkOut: newCheckOut });
      const response = await fetch(`${API_URL}/api/customer/reservations/${editingId}/reschedule-preview?${params}`, {
        headers: { Authorization: `Bearer ${session.token}` }
      });
      if (response.status === 401) { onSessionExpired(); return; }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Müsaitlik ve fiyat kontrol edilemedi.");
      setPreview({ ...result, checkIn: newCheckIn, checkOut: newCheckOut });
    } catch (err) {
      setDateError(err.message || "Sunucuyla bağlantı kurulamadı.");
    } finally {
      setDateBusy(false);
    }
  }

  async function confirmNewDates() {
    if (!editingId || !preview?.available || dateBusy || !validNewDates()) return;
    if (preview.checkIn !== newCheckIn || preview.checkOut !== newCheckOut) {
      setPreview(null);
      setDateError("Tarihler değişti. Lütfen fiyatı yeniden kontrol et.");
      return;
    }
    setDateBusy(true);
    setDateError("");
    try {
      const response = await fetch(`${API_URL}/api/customer/reservations/${editingId}/reschedule`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ checkIn: newCheckIn, checkOut: newCheckOut })
      });
      if (response.status === 401) { onSessionExpired(); return; }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Rezervasyon güncellenemedi.");
      setReservations((items) => items.map((item) => item.id === editingId
        ? { ...item, checkIn: newCheckIn, checkOut: newCheckOut, totalPrice: result.totalPrice, roomNumber: result.roomNumber }
        : item));
      setDateNotice(`#${editingId} numaralı rezervasyon güncellendi. Yeni toplam: ${trMoney(result.totalPrice)}.`);
      setPreview(null);
      setEditingId(null);
      setReload((value) => value + 1);
    } catch (err) {
      setPreview(null);
      setDateError(err.message || "Güncelleme başarısız.");
    } finally {
      setDateBusy(false);
    }
  }
  
async function requestCheckin(id) {
  if (checkinBusyId !== null) return;

  const arrivalTime = arrivalTimes[id] || "14:00";

  setCheckinBusyId(id);
  setCheckinError("");
  setNotice("");

  try {
    const response = await fetch(
      `${API_URL}/api/customer/reservations/${id}/checkin`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ arrivalTime })
      }
    );

    if (response.status === 401) {
      onSessionExpired();
      return;
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "Check-in talebi gönderilemedi.");
    }

    setReservations((items) =>
      items.map((item) =>
        item.id === id
          ? {
              ...item,
              checkinStatus: data.checkin.status,
              arrivalTime
            }
          : item
      )
    );

    setNotice(`#${id} numaralı rezervasyonun check-in talebi alındı.`);
  } catch (err) {
    setCheckinError(err.message || "Sunucuyla bağlantı kurulamadı.");
  } finally {
    setCheckinBusyId(null);
  }
}

  async function claimRequest(event) {
    event.preventDefault();
    if (claimBusy) return;

    const reservationId = Number(claimReservationId);

    if (!Number.isSafeInteger(reservationId) || reservationId <= 0) {
      setClaimError("Geçerli bir rezervasyon numarası gir.");
      return;
    }

    setClaimBusy(true);
    setClaimError("");
    setClaimNotice("");
    setClaimRequested(false);
    setClaimCode("");

    try {
      const response = await fetch(
        `${API_URL}/api/customer/reservation-claims/request`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ reservationId })
        }
      );

      if (response.status === 401) {
        onSessionExpired();
        return;
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Doğrulama kodu gönderilemedi.");
      }

      setClaimRequested(true);
      setClaimNotice(
        "Test e-postası oluşturuldu. Backend terminalindeki " +
        "Ethereal önizleme bağlantısını açarak kodu görebilirsin."
      );
    } catch (err) {
      setClaimError(err.message || "Sunucuyla bağlantı kurulamadı.");
    } finally {
      setClaimBusy(false);
    }
  }

  async function claimVerify(event) {
    event.preventDefault();
    if (claimBusy || !claimRequested) return;

    const reservationId = Number(claimReservationId);
    const code = claimCode.trim();

    if (
      !Number.isSafeInteger(reservationId) ||
      reservationId <= 0 ||
      !/^\d{6}$/.test(code)
    ) {
      setClaimError("Rezervasyon numarası ve 6 haneli kod gerekli.");
      return;
    }

    setClaimBusy(true);
    setClaimError("");
    setClaimNotice("");

    try {
      const response = await fetch(
        `${API_URL}/api/customer/reservation-claims/verify`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ reservationId, code })
        }
      );

      if (response.status === 401) {
        onSessionExpired();
        return;
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Kod doğrulanamadı.");
      }

      setClaimNotice(
        `#${reservationId} rezervasyonu hesabına eklendi.`
      );
      setClaimCode("");
      setClaimReservationId("");
      setClaimRequested(false);
      setReload((value) => value + 1);
    } catch (err) {
      setClaimError(err.message || "Sunucuyla bağlantı kurulamadı.");
    } finally {
      setClaimBusy(false);
    }
  }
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
      closeDateEditor();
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
        {checkinError && <p className="ns-my-error" role="alert">{checkinError}</p>}
        {notice && <p className="ns-my-notice" role="status">{notice}</p>}
        {dateNotice && <p className="ns-my-notice" role="status">{dateNotice}</p>}
        <GuestReservationClaim session={session} onSessionExpired={onSessionExpired} onClaimed={() => setReload((x) => x + 1)} />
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
              const canReschedule = canCancel;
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
                    <button type="button" aria-expanded={isOpen} onClick={() => { setSelectedId(isOpen ? null : item.id); closeDateEditor(); setConfirmCancelId(null); }}>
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
                      <section className="ns-manage-section" aria-label="Rezervasyon yönetimi">
                        <h3>Rezervasyonu Yönet</h3>
                        <p className="ns-manage-help">Konaklamanla ilgili değişiklikleri buradan yapabilirsin.</p>
                        {canReschedule && <button type="button" className="ns-manage-date-button"
                          aria-expanded={editingId === item.id}
                          onClick={() => editingId === item.id ? closeDateEditor() : openDateEditor(item)}>
                          {editingId === item.id ? "Tarih düzenlemeyi kapat" : "Tarihleri Değiştir"}
                        </button>}
                        {!canReschedule && <p className="ns-manage-muted">Bu rezervasyonun tarihleri artık değiştirilemez.</p>}
                        {editingId === item.id && (
                          <div className="ns-manage-date-panel">
                            <form onSubmit={previewDates} className="ns-manage-date-form">
                              <label>Yeni giriş tarihi
                                <input type="date" required min={today} value={newCheckIn}
                                  onChange={(event) => { setNewCheckIn(event.target.value); setPreview(null); setDateError(""); }} />
                              </label>
                              <label>Yeni çıkış tarihi
                                <input type="date" required min={newCheckIn || today} value={newCheckOut}
                                  onChange={(event) => { setNewCheckOut(event.target.value); setPreview(null); setDateError(""); }} />
                              </label>
                              <button type="submit" disabled={dateBusy}>{dateBusy ? "Kontrol ediliyor…" : "Müsaitlik ve Yeni Fiyatı Kontrol Et"}</button>
                            </form>
                            {preview && <div className="ns-manage-quote" role="status">
                              <strong>{preview.available ? `${preview.availableCount} müsait oda bulundu` : "Yeni tarihlerde müsait oda yok"}</strong>
                              <p>{preview.nights} gece · Oda: {trMoney(preview.roomTotal)} · Ek hizmetler: {trMoney(preview.extrasTotal)}</p>
                              <p>Yeni toplam: <strong>{trMoney(preview.totalPrice)}</strong></p>
                              <p>Son onay sırasında müsaitlik tekrar kontrol edilir.</p>
                              {preview.available && <button type="button" disabled={dateBusy} onClick={confirmNewDates}>
                                {dateBusy ? "Kaydediliyor…" : "Yeni Tarihleri Onayla"}
                              </button>}
                            </div>}
                            {dateError && <p className="ns-my-error" role="alert">{dateError}</p>}
                          </div>
                        )}
                      </section>
<section className="ns-manage-section" aria-label="Dijital check-in">
  <h3>Dijital Check-in</h3>

  {item.checkinStatus ? (
    <div role="status">
      <p>
        Durum: <strong>
          {{
            requested: "Talep gönderildi",
            approved: "Talep onaylandı",
            checked_in: "Giriş yapıldı",
            checked_out: "Çıkış tamamlandı"
          }[item.checkinStatus] || item.checkinStatus}
        </strong>
      </p>
      {item.arrivalTime && (
        <p>Tahmini varış: {item.arrivalTime}</p>
      )}
    </div>
  ) : (
    <p>Henüz dijital check-in talebi oluşturulmadı.</p>
  )}

  {item.status === "confirmed" &&
    (!item.checkinStatus || item.checkinStatus === "requested") &&
    dateKey(item.checkOut) > today && (
      <div className="ns-manage-date-panel">
        <label>
          Tahmini varış saati
          <input
            type="time"
            value={arrivalTimes[item.id] ?? item.arrivalTime ?? "14:00"}
            onChange={(event) =>
              setArrivalTimes((current) => ({
                ...current,
                [item.id]: event.target.value
              }))
            }
          />
        </label>

        <button
          type="button"
          disabled={checkinBusyId !== null}
          onClick={() => requestCheckin(item.id)}
        >
          {checkinBusyId === item.id
            ? "Talep gönderiliyor…"
            : item.checkinStatus === "requested"
              ? "Varış Saatini Güncelle"
              : "Check-in Talebi Gönder"}
        </button>
      </div>
    )}

  {item.status === "confirmed" && (!item.checkinStatus || item.checkinStatus === "requested") && dateKey(item.checkOut) <= today && (
    <p>Çıkış tarihi geldiği veya geçtiği için yeni dijital check-in talebi oluşturulamaz.</p>
  )}

  {item.status === "confirmed" && item.checkinStatus === "approved" && (
    <p>Talebin onaylandı. Otele giriş işlemini resepsiyon tamamlayacaktır.</p>
  )}

  {item.status === "pending" && (
    <p>Check-in talebi için rezervasyonun onaylanması gerekiyor.</p>
  )}

  {item.status === "cancelled" && (
    <p>İptal edilmiş rezervasyon için check-in yapılamaz.</p>
  )}
</section>

                      <section className="ns-manage-danger" aria-label="Kritik işlemler">
                        <h3>İptal işlemleri</h3>
                        <p>{canCancel ? "Rezervasyon iptali geri alınamaz. İptal etmeden önce bilgilerini kontrol et." : "Bu rezervasyon şu anda iptal edilemez."}</p>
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
                      </section>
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
