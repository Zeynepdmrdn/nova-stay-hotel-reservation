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
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const today = TODAY();

  useEffect(() => () => pending.current?.abort(), []);

  function clearResults() {
    pending.current?.abort();
    pending.current = null;
    setAvailable(null);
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
      const response = await fetch(`${apiUrl}/api/availability?${query}`, { signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Müsaitlik sorgulanamadı.");
      if (!Array.isArray(data)) throw new Error("Sunucudan beklenmeyen oda verisi geldi.");
      if (!controller.signal.aborted) setAvailable(data);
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
      <p className="nsr-lead">Hoş geldiniz. Tarihlerinizi belirleyin; yalnızca gerçekten müsait odalarımızı gösterelim.</p>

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
          {available.length ? (
            <>
              <div className="nsr-room-list">
                {available.map((room) => (
                  <article className="nsr-room" key={room.id}>
                    {room.image ? <img src={room.image} alt={`${room.name} oda görünümü`} loading="lazy" decoding="async" /> : <div className="nsr-room-placeholder" aria-hidden="true">✧</div>}
                    <div className="nsr-room-details">
                      <strong>{room.name}</strong>
                      <span>{room.capacity} kişilik · {Number(room.available_count)} müsait oda</span>
                      <span className="nsr-price">{Number(room.price).toLocaleString("tr-TR")} TL <small>/ gece</small></span>
                    </div>
                  </article>
                ))}
              </div>
              <button type="button" className="nsr-discover" onClick={revealRooms}>
                Uygun Odaları Keşfet <span aria-hidden="true">↗</span>
              </button>
            </>
          ) : <p className="nsr-empty">Bu tarihlerde uygun oda bulunamadı. Farklı tarihler deneyebilirsiniz.</p>}
        </section>
      )}
      <p className="nsr-note">Fiyatlar ve müsaitlik bilgileri otelimizin mevcut sisteminden alınır. Oda kapılarını keşfetme deneyimi bir sonraki geliştirmede eklenecek.</p>
    </div>
  );
}
