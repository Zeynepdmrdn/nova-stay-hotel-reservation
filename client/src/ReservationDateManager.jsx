import { useEffect, useState } from "react";
import "./ReservationDateManager.css";

const dateKey = (value) => typeof value === "string" ? value.slice(0, 10) : "";
const trMoney = (value) => Number(value).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
export default function ReservationDateManager({ session, apiUrl, onBack, onSessionExpired }) {
  const [list, setList] = useState([]);
  const [selected, setSelected] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const headers = { Authorization: `Bearer ${session.token}` };
  const eligible = list.filter((item) => ["pending", "confirmed"].includes(item.status) && dateKey(item.checkIn) > localToday());

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiUrl}/api/customer/reservations`, { headers: { Authorization: `Bearer ${session.token}` }, signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) { onSessionExpired(); throw new Error("Oturum sona erdi."); }
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Rezervasyonlar getirilemedi.");
        if (!Array.isArray(result.reservations)) throw new Error("Geçersiz sunucu yanıtı.");
        setList(result.reservations);
      })
      .catch((err) => { if (err.name !== "AbortError") setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [apiUrl, session.token, onSessionExpired]);

  function changeSelected(value) {
    setSelected(value);
    const entry = list.find((r) => String(r.id) === value);
    setCheckIn(dateKey(entry?.checkIn));
    setCheckOut(dateKey(entry?.checkOut));
    setQuote(null); setError(""); setSuccess("");
  }
  function validate() {
    if (!selected || !checkIn || !checkOut || checkIn < localToday() || checkOut <= checkIn) {
      setError("Lütfen rezervasyon ve geçerli gelecek tarihleri seçin."); return false;
    }
    return true;
  }
  async function preview(event) {
    event.preventDefault();
    if (!validate()) return;
    setBusy(true); setQuote(null); setSuccess(""); setError("");
    try {
      const params = new URLSearchParams({ checkIn, checkOut });
      const response = await fetch(`${apiUrl}/api/customer/reservations/${selected}/reschedule-preview?${params}`, { headers });
      if (response.status === 401) { onSessionExpired(); return; }
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Kontrol başarısız.");
      setQuote(result);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!quote?.available || !validate()) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`${apiUrl}/api/customer/reservations/${selected}/reschedule`, {
        method: "PATCH", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ checkIn, checkOut })
      });
      if (response.status === 401) { onSessionExpired(); return; }
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Güncelleme başarısız.");
      setSuccess(`#${result.reservationId} güncellendi. Yeni toplam: ${trMoney(result.totalPrice)}. Oda ${result.roomNumber}.`);
      setList((prev) => prev.map((r) => String(r.id) === selected ? { ...r, checkIn, checkOut, totalPrice: result.totalPrice, roomNumber: result.roomNumber } : r));
      setQuote(null);
    } catch (err) { setQuote(null); setError(err.message); }
    finally { setBusy(false); }
  }
  return <main className="ns-date-page">
    <section className="ns-date-panel">
      <button type="button" className="ns-date-back" onClick={onBack}>← NOVA STAY'e dön</button>
      <p className="ns-date-kicker">REZERVASYON YÖNETİMİ</p>
      <h1>Rezervasyon Tarihini Değiştir</h1>
      <p>Giriş yapmış olduğun hesaba ait, henüz başlamamış rezervasyonların tarihini değiştirebilirsin.</p>
      {loading ? <p>Rezervasyonlar yükleniyor…</p> : eligible.length === 0 ? <p>Değiştirilebilir rezervasyon bulunamadı.</p> :
      <form onSubmit={preview} className="ns-date-form">
        <label>Rezervasyon
          <select required value={selected} onChange={(event) => changeSelected(event.target.value)}>
            <option value="">Rezervasyon seç</option>
            {eligible.map((item) => <option value={item.id} key={item.id}>#{item.id} · {item.roomType} · {dateKey(item.checkIn)} — {dateKey(item.checkOut)}</option>)}
          </select>
        </label>
        <label>Yeni giriş tarihi
          <input type="date" required min={localToday()} value={checkIn} onChange={(event) => { setCheckIn(event.target.value); setQuote(null); setSuccess(""); }} />
        </label>
        <label>Yeni çıkış tarihi
          <input type="date" required min={checkIn || localToday()} value={checkOut} onChange={(event) => { setCheckOut(event.target.value); setQuote(null); setSuccess(""); }} />
        </label>
        <button type="submit" disabled={busy || !selected}>{busy ? "Kontrol ediliyor…" : "Müsaitlik ve Yeni Fiyatı Kontrol Et"}</button>
      </form>}
      {quote && <div className="ns-date-result" role="status">
        <strong>{quote.available ? `${quote.availableCount} uygun oda bulundu` : "Seçilen tarihlerde uygun oda yok"}</strong>
        <p>{quote.nights} gece · Oda {trMoney(quote.roomTotal)} · Ek hizmetler {trMoney(quote.extrasTotal)}</p>
        <p>Yeni toplam: <strong>{trMoney(quote.totalPrice)}</strong></p>
        <p>Fiyat önceki rezervasyondaki gecelik oda tarifesi üzerinden hesaplanır. Son onayda müsaitlik tekrar kontrol edilir.</p>
        {quote.available && <button type="button" disabled={busy} onClick={save}>{busy ? "Kaydediliyor…" : "Yeni Tarihleri Onayla"}</button>}
      </div>}
      {error && <p role="alert" className="ns-date-error">{error}</p>}
      {success && <p role="status" className="ns-date-success">{success}</p>}
      <p className="ns-date-footnote">Bu işlem sadece hesabına bağlı rezervasyonlar için geçerlidir. Oda tipi değişmez; gerekirse aynı tipte başka bir fiziksel oda atanabilir.</p>
    </section>
  </main>;
}
