import { Suspense, lazy, useEffect, useRef, useState } from "react";
import "./HotelRoomExplorer.css";
const RoomWalk3D = lazy(() => import("./RoomWalk3D"));
const RoomWalkOther3D = lazy(() => import("./RoomWalkOther3D"));
import BookingExtras from "./BookingExtras.jsx";
import { quoteReservation } from "./bookingExtras";

function sharpPhoto(url) {
  if (!url || typeof url !== "string") return "";
  if (!url.startsWith("https://images.unsplash.com/")) return url;
  try { const u = new URL(url); u.searchParams.set("w", "1600"); u.searchParams.set("q", "86"); return u.href; }
  catch { return url; }
}

// NOVA STAY 44 - Standard and Suite; choose only room types returned by availability.
const canTour = (room) => /standard|standart|suite|suit|süit|deluxe|delüks|deluks/i.test(String(room?.name || ""));
const roomTourKind = (room) => {
  const n = String(room?.name || "").toLocaleLowerCase("tr-TR");
  if (/standard|standart/.test(n)) return "standard";
  if (/suite|suit|süit/.test(n)) return "suite";
  return "deluxe";
};

const money = (value) => Number(value || 0).toLocaleString("tr-TR");
const daysBetween = (start, end) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);

// Uses the SAME API as the original booking page. Only the presentation differs.
export default function HotelRoomExplorer({ selection, apiUrl, onBack, onBooked }) {
  const { checkIn, checkOut, guests } = selection;
  const rooms = Array.isArray(selection.rooms) ? selection.rooms : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [page, setPage] = useState("explore");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [selectedExtras, setSelectedExtras] = useState([]);
  const [accountAfterBooking, setAccountAfterBooking] = useState(false);
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);
  const controller = useRef(null);
  const activeRoom = rooms[activeIndex];
  const nights = daysBetween(checkIn, checkOut);
  const quote = quoteReservation({checkIn, checkOut, guests, nightlyPrice: Number(activeRoom?.price || 0), selectedExtras});

  useEffect(() => () => controller.current?.abort(), []);

  function inspectRoom(index) {
    if (page !== "explore") return;
    setActiveIndex(index);
    setSelectedExtras([]);
  }

  async function reserveRoom(event) {
    event.preventDefault();
    if (!activeRoom || busy) return;
    setError("");
    if (fullName.trim().length < 2 || fullName.trim().length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !phone.trim()) {
      setError("Lütfen geçerli ad soyad, e-posta ve telefon bilgileri girin.");
      return;
    }
    if (!detailsConfirmed) {
      setError("Rezervasyon bilgilerinizi kontrol ettiğinizi onaylayın.");
      return;
    }
    if (!quote.valid) {
      setError("Tarih veya ek hizmet seçiminiz geçersiz. Lütfen tekrar kontrol edin.");
      return;
    }
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    try {
      const response = await fetch(`${apiUrl}/api/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: request.signal,
        body: JSON.stringify({
          guestName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          roomTypeId: activeRoom.id,
          checkIn,
          checkOut,
          guests: Number(guests),
          selectedExtras,
          accountAfterBooking
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.message || "Rezervasyon oluşturulamadı.");
      setReceipt({
        id: data.reservationId,
        roomNumber: data.roomNumber,
        price: data.totalPrice,
        roomName: activeRoom.name
      });
      setPage("success");
      onBooked?.();
    } catch (err) {
      if (err.name !== "AbortError") setError(err.message || "Rezervasyon sırasında bağlantı hatası oluştu.");
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }

  if (!activeRoom) {
    return (
      <div className="nrx-empty">
        <h2>Uygun oda bulunamadı.</h2>
        <p>Farklı konaklama tarihleri belirleyebilirsiniz.</p>
        <button type="button" onClick={onBack}>Resepsiyona Dön</button>
      </div>
    );
  }

  return (
    <div className="nrx">
      <header className="nrx-topbar">
        <div className="nrx-logo"><span className="nrx-emblem">✧</span> NOVA STAY <small>VIRTUAL HOTEL EXPERIENCE</small></div>
        <div className="nrx-steps" aria-label="Rezervasyon adımları">
          <span className="nrx-step-done">1 <b>Müsaitlik</b></span>
          <span aria-hidden="true">›</span>
          <span className={page === "explore" || page === "tour" ? "nrx-step-current" : "nrx-step-done"}>2 <b>Odaları Keşfet</b></span>
          <span aria-hidden="true">›</span>
          <span className={page === "checkout" || page === "success" ? "nrx-step-current" : ""}>3 <b>Rezervasyon</b></span>
        </div>
      </header>

      {page === "explore" && (
        <>
          <div className="nrx-heading">
            <div className="nrx-eyebrow">SANA ÖZEL SEÇENEKLER · {checkIn} — {checkOut} · {guests} MİSAFİR</div>
            <h2>Size Uygun Odaları Keşfedin</h2>
            <p>Seçtiğiniz tarihlerdeki odaları inceleyin. 3D turda yatak odasından özel banyo kapısını açıp banyoya yürüyebilirsiniz.</p>
          </div>
          <div className="nrx-explore-grid">
            <section className="nrx-hall" aria-label="Uygun odaların kapıları">
              <div className="nrx-hall-caption"><span>✦</span> NOVA STAY · ODA KORİDORU <span>✦</span></div>
              <div className="nrx-door-grid">
                {rooms.map((room, index) => (
                  <button
                    type="button"
                    key={room.id}
                    aria-pressed={activeIndex === index}
                    aria-label={`${room.name} oda kapısını aç ve incele`}
                    onClick={() => inspectRoom(index)}
                    onMouseEnter={() => inspectRoom(index)}
                    onFocus={() => inspectRoom(index)}
                    className={`nrx-door-button${index === activeIndex ? " nrx-door-button--selected" : ""}`}
                  >
                    <span className="nrx-arch">
                      <span className="nrx-arch-title">{room.name}</span>
                      <span className="nrx-door-opening">
                        <span className="nrx-room-peek" style={room.image ? { backgroundImage: `url("${sharpPhoto(room.image)}")` } : undefined} />
                        <span className="nrx-door-leaf" aria-hidden="true"><span className="nrx-door-handle" /></span>
                      </span>
                      <span className="nrx-arch-label">{activeIndex === index ? "KAPI AÇIK · İNCELE" : "KAPIYI AÇ"}</span>
                    </span>
                    <span className="nrx-door-info">
                      <strong>{room.name}</strong>
                      <span>{room.capacity} kişiye kadar</span>
                      <b>{money(room.price)} TL <small>/ gece</small></b>
                    </span>
                  </button>
                ))}
              </div>
              <div className="nrx-hall-foot">✧ Kapılar masaüstünde üzerine gelince, telefonda dokununca açılır.</div>
            </section>

            <aside className="nrx-detail" aria-live="polite">
              <div className="nrx-detail-topline"><span>ODA ÖNİZLEMESİ</span><span>{activeIndex + 1} / {rooms.length}</span></div>
              <div className="nrx-detail-title"><h3>{activeRoom.name}</h3><strong>{money(activeRoom.price)} TL<small> / gece</small></strong></div>
              <p className="nrx-metadata">♧ {activeRoom.capacity} kişilik kapasite · {Number(activeRoom.available_count || 0)} müsait oda</p>
              <div className="nrx-photo">
                {activeRoom.image ? <img src={sharpPhoto(activeRoom.image)} alt={`${activeRoom.name} oda içinin fotoğrafı`} loading="eager" decoding="async" /> : <div className="nrx-no-photo">Oda fotoğrafı henüz eklenmedi.</div>}
                <span className="nrx-photo-label">ODA İÇİ ÖNİZLEME</span>
              </div>
              <p className="nrx-description">{activeRoom.description || "Odanızı seçmeden önce kapasite ve fiyat bilgilerini inceleyebilirsiniz."}</p>
              <div className="nrx-highlights"><span>✓ Güncel müsaitlik</span><span>✓ Gerçek fiyat</span><span>✓ Güvenli rezervasyon</span></div>
              <div className="nrx-summary"><span>{nights} gece · {guests} misafir</span><strong>Toplam {money(Number(activeRoom.price) * nights)} TL</strong></div>
              {canTour(activeRoom) && <button className="nrx-cta" type="button" onClick={() => { setError(""); setPage("tour"); }}>Odayı ve banyoyu 3D gezin <span aria-hidden="true">→</span></button>}
              <button className={canTour(activeRoom) ? "nrx-secondary" : "nrx-cta"} type="button" onClick={() => { setError(""); setPage("checkout"); }}>Bu Odayı Seç <span aria-hidden="true">→</span></button>
              {rooms.length > 1 && <button className="nrx-secondary" type="button" onClick={() => inspectRoom((activeIndex + 1) % rooms.length)}>Başka Uygun Oda Tipine Göz At</button>}
              <button className="nrx-backlink" type="button" onClick={onBack}>← Tarihleri değiştirmek için resepsiyona dön</button>
            </aside>
          </div>
        </>
      )}

      {page === "tour" && (
        <Suspense fallback={<div className="nrx-empty" role="status">3D oda ve banyo deneyimi yükleniyor…</div>}>
          {roomTourKind(activeRoom) === "deluxe"
            ? <RoomWalk3D room={activeRoom} onBack={() => setPage("explore")} onChoose={() => { setError(""); setPage("checkout"); }} />
            : <RoomWalkOther3D room={activeRoom} variant={roomTourKind(activeRoom)} onBack={() => setPage("explore")} onChoose={() => { setError(""); setPage("checkout"); }} />}
        </Suspense>
      )}

      {page === "checkout" && (
        <div className="nrx-checkout-layout">
          <div className="nrx-checkout-preview">
            <div className="nrx-eyebrow">SON ADIM · REZERVASYON</div>
            <h2>Konaklamanızı tamamlayın.</h2>
            <p>Seçtiğiniz odayı aynı NOVA STAY rezervasyon sistemi üzerinden ayırtıyoruz.</p>
            {activeRoom.image && <img src={sharpPhoto(activeRoom.image)} alt={`${activeRoom.name} oda görünümü`} />}
            <div className="nrx-recap"><strong>{activeRoom.name}</strong><span>{checkIn} — {checkOut}</span><span>{guests} misafir · {nights} gece</span><b>Tahmini toplam {money(quote.total)} TL</b></div>
            <button type="button" className="nrx-backlink" onClick={() => { setPage("explore"); setError(""); }}>← Odalara geri dön</button>
          </div>
          <div className="nrx-checkout-form-wrap">
            <h3>Misafir Bilgileri</h3>
            <p>Rezervasyon talebinizi almak için iletişim bilgilerinize ihtiyacımız var.</p>
            <BookingExtras key={activeRoom.id} checkIn={checkIn} checkOut={checkOut} guests={guests} nightlyPrice={Number(activeRoom.price)} initialSelected={selectedExtras} onChange={setSelectedExtras} />
            <form onSubmit={reserveRoom} className="nrx-checkout-form">
              <label>Ad Soyad<input autoComplete="name" type="text" minLength={2} maxLength={100} required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Adınız ve soyadınız" /></label>
              <label>E-posta Adresi<input autoComplete="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ornek@email.com" /></label>
              <label>Telefon<input autoComplete="tel" type="tel" maxLength={30} required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05XX XXX XX XX" /></label>
              <label className="nrx-account-option" style={{display:"flex",alignItems:"flex-start",gap:"10px",margin:"14px 0"}}>
                <input type="checkbox" checked={accountAfterBooking} onChange={e=>setAccountAfterBooking(e.target.checked)} style={{width:18,height:18,marginTop:2,flexShrink:0}} />
                <span>Rezervasyondan sonra ücretsiz hesap oluşturmak istiyorum. <small style={{display:"block",fontWeight:400}}>Hesap oluşturmak isteğe bağlıdır; doğrulama bağlantısı rezervasyon e-posta adresin üzerinden iletilir.</small></span>
              </label>
              <label className="nrx-account-option" style={{display:"flex",alignItems:"flex-start",gap:"10px",margin:"14px 0"}}>
                <input type="checkbox" required checked={detailsConfirmed} onChange={e=>setDetailsConfirmed(e.target.checked)} style={{width:18,height:18,marginTop:2,flexShrink:0}} />
                <span>İletişim ve konaklama bilgilerimin doğru olduğunu onaylıyorum. <small style={{display:"block",fontWeight:400}}>Bu onay pazarlama izni değildir.</small></span>
              </label>
              <div className="nrx-form-notice">Ödeme alınmaz. Rezervasyonunuz oluşturulduğunda <strong>onay bekliyor</strong> durumunda kaydedilir.</div>
              {error && <p className="nrx-error" role="alert">{error}</p>}
              <button className="nrx-cta" type="submit" disabled={busy}>{busy ? "Rezervasyon oluşturuluyor…" : "Rezervasyon Talebini Gönder →"}</button>
            </form>
          </div>
        </div>
      )}

      {page === "success" && receipt && (
        <div className="nrx-success" role="status">
          <span className="nrx-success-icon">✓</span>
          <span className="nrx-eyebrow">NOVA STAY · REZERVASYON</span>
          <h2>Rezervasyon talebiniz alındı.</h2>
          <p>Odamız için talebiniz oluşturuldu. Rezervasyonunuz henüz onaylanmadı.</p>
          <div className="nrx-success-ticket"><span>Rezervasyon No: <strong>#{receipt.id}</strong></span><span>{receipt.roomName} · Oda {receipt.roomNumber}</span><span>{checkIn} — {checkOut}</span><strong>{money(receipt.price)} TL</strong><em>Durum: Onay bekliyor</em></div>
          {accountAfterBooking && <p>Üyelik isteğiniz kaydedildi. Hesap etkinleştirme bağlantısı için e-posta kutunuzu kontrol edin. Demo modunda bağlantı test e-postasında bulunur.</p>}
        </div>
      )}
    </div>
  );
}
