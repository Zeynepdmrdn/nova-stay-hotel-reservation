import { useEffect, useRef, useState } from "react";
import "./HotelReception.css";

const TODAY = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};

function validDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === text;
}

function nightCount(checkIn, checkOut) {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
}

export default function HotelReception({ apiUrl, initialCheckIn = "", initialCheckOut = "", initialGuests = 2, onRoomsFound }) {
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [guests, setGuests] = useState(Number(initialGuests) || 2);
  const [available, setAvailable] = useState(null);
  const [allRooms, setAllRooms] = useState(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const today = TODAY();

  useEffect(() => () => pending.current?.abort(), []);

  function clearResults() {
    pending.current?.abort();
    pending.current = null;
    setAvailable(null);
    setAllRooms(null);
    setError("");
    setSearching(false);
  }

  async function searchAvailability(event) {
    event.preventDefault();
    clearResults();
    const nights = validDate(checkIn) && validDate(checkOut) ? nightCount(checkIn, checkOut) : 0;
    if (!validDate(checkIn) || !validDate(checkOut) || checkIn < today || nights < 1 || nights > 365 || !Number.isInteger(guests) || guests < 1 || guests > 20) {
      setError("Lütfen bugünden itibaren geçerli tarihler ve 1–20 arasında misafir sayısı seçin. En fazla 365 gece konaklanabilir.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setSearching(true);
    try {
      const query = new URLSearchParams({ checkIn, checkOut, guests: String(guests) });
      // Gerçek müsaitlik kaynağı ve tüm oda tipleri ayrı sorgulanır.
      // /api/availability yalnızca müsait tipleri döndürse bile dolu tipler gizlenmez.
      const [availabilityResponse, roomsResponse] = await Promise.all([
        fetch(`${apiUrl}/api/availability?${query}`, { signal: controller.signal }),
        fetch(`${apiUrl}/api/rooms`, { signal: controller.signal })
      ]);
      const [data, catalog] = await Promise.all([
        availabilityResponse.json(),
        roomsResponse.json()
      ]);
      if (!availabilityResponse.ok) throw new Error(data.message || "Müsaitlik sorgulanamadı.");
      if (!roomsResponse.ok) throw new Error("Oda tipleri alınamadı.");
      if (!Array.isArray(data) || !Array.isArray(catalog)) {
        throw new Error("Sunucudan beklenmeyen oda verisi geldi.");
      }
      const availableById = new Map(
        data.filter((room) => Number(room.available_count) > 0).map((room) => [String(room.id), room])
      );
      const eligibleRooms = data.filter((room) => Number(room.available_count) > 0);
      const roomList = catalog.map((room) => {
        const availableRoom = availableById.get(String(room.id));
        const enoughCapacity = Number(room.capacity) >= Number(guests);
        return {
          ...room,
          ...(availableRoom || {}),
          available_count: availableRoom ? Number(availableRoom.available_count) : 0,
          availabilityLabel: !enoughCapacity
            ? `${guests} misafir için kapasite yetersiz`
            : availableRoom ? `${Number(availableRoom.available_count)} müsait oda` : "Bu tarihlerde müsait değil"
        };
      });
      if (!controller.signal.aborted) {
        setAvailable(eligibleRooms);
        setAllRooms(roomList);
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message || "Sunucuya ulaşılamadı.");
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
        pending.current = null;
      }
    }
  }

  function revealRooms() {
    if (!available?.length) return;
    onRoomsFound?.({ checkIn, checkOut, guests, rooms: available });
  }

  const nights = validDate(checkIn) && validDate(checkOut) ? nightCount(checkIn, checkOut) : 0;

  return (
    <div className="nsr">
      <span className="nsr-eyebrow">NOVA STAY · RESEPSİYON</span>
      <h3>Konaklamanızı birlikte planlayalım.</h3>
      <p className="nsr-lead">Hoş geldiniz. Tarihlerinizi belirleyin; müsait ve dolu oda tiplerini birlikte inceleyin.</p>

      <form className="nsr-form" onSubmit={searchAvailability}>
        <div className="nsr-fields">
          <label className="nsr-field">
            <span>Giriş tarihi</span>
            <input type="date" value={checkIn} min={today} required onChange={(e) => {
              const next = e.target.value;
              setCheckIn(next);
              if (checkOut && checkOut <= next) setCheckOut("");
              clearResults();
            }} />
          </label>
          <label className="nsr-field">
            <span>Çıkış tarihi</span>
            <input type="date" value={checkOut} min={checkIn || today} required onChange={(e) => { setCheckOut(e.target.value); clearResults(); }} />
          </label>
        </div>
        <label className="nsr-field">
          <span>Misafir sayısı</span>
          <select value={guests} onChange={(e) => { setGuests(Number(e.target.value)); clearResults(); }}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} misafir</option>)}
          </select>
        </label>
        <div className="nsr-form-footer">
          <span className="nsr-nights">{nights > 0 ? `${nights} gece konaklama` : "Tarihlerinizi seçin"}</span>
          <button type="submit" className="nsr-search" disabled={searching}>
            {searching ? "Uygun odalar aranıyor…" : "Uygun Odaları Bul"}
          </button>
        </div>
      </form>

      {error && <p className="nsr-error" role="alert">{error}</p>}
      {available !== null && !error && (
        <section className="nsr-availability" aria-live="polite" aria-label="Müsait odalar">
          <div className="nsr-availability-header">
            <span className="nsr-eyebrow">MÜSAİTLİK SONUCU</span>
            <strong>{available.length ? `${available.length} uygun oda tipi` : "Uygun oda bulunamadı"}</strong>
          </div>
          {allRooms?.length ? (
            <>
              <div className="nsr-room-list">
                {allRooms.map((room) => (
                  <article className="nsr-room" key={room.id} style={Number(room.available_count) === 0 ? { opacity: 0.65 } : undefined}>
                    {room.image ? <img src={room.image} alt={`${room.name} oda görünümü`} loading="lazy" decoding="async" /> : <div className="nsr-room-placeholder" aria-hidden="true">✧</div>}
                    <div className="nsr-room-details">
                      <strong>{room.name}</strong>
                      <span>{room.capacity} kişilik · {room.availabilityLabel}</span>
                      <span className="nsr-price">{Number(room.price).toLocaleString("tr-TR")} TL <small>/ gece</small></span>
                    </div>
                  </article>
                ))}
              </div>
              {available.length > 0 ? (
                <button type="button" className="nsr-discover" onClick={revealRooms}>
                  Uygun Odaları Keşfet <span aria-hidden="true">↗</span>
                </button>
              ) : (
                <p className="nsr-empty">Bu kriterlerle rezervasyon yapılabilecek oda yok. Başka tarih veya misafir sayısı deneyin.</p>
              )}
            </>
          ) : <p className="nsr-empty">Bu tarihlerde uygun oda bulunamadı. Farklı tarihler deneyebilirsiniz.</p>}
        </section>
      )}
      <p className="nsr-note">Müsaitlik bilgileri sunucudan alınır. Yalnızca müsait odalar rezervasyona açılır; fiyatlar gecelik ücrettir.</p>
    </div>
  );
}
