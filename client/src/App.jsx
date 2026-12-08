import { useEffect, useRef, useState } from "react";
import "./App.css";
import HotelEntrance from "./HotelEntrance";
import "./Checkout.css";
import AdminDashboard from "./AdminDashboard";
import CustomerAuth from "./CustomerAuth";
import MyReservations from "./MyReservations";
import "./CustomerAuth.css";
import BookingExtras from "./BookingExtras.jsx";
import { quoteReservation } from "./bookingExtras";

const API_URL = "http://localhost:3001";

const money = (amount) =>
  Number(amount).toLocaleString("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 0
  });

// UTC kullanarak yaz/kis saati degisimlerinden etkilenmeyen gece sayisi.
function countNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

function displayDate(value) {
  if (!value) return "-";
  return new Date(`${value}T12:00:00`).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function App() {
  const [adminOpen, setAdminOpen] = useState(false);
  const [customerAuthOpen, setCustomerAuthOpen] = useState(false);
  const [myReservationsOpen, setMyReservationsOpen] = useState(false);
  // JWT is only kept in memory. Refreshing the page ends this customer session.
  const [customerSession, setCustomerSession] = useState(null);
  // Oda verileri
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [availableRooms, setAvailableRooms] = useState(null);
  const [searching, setSearching] = useState(false);
  const searchVersion = useRef(0);
  // Rezervasyon arama bilgileri
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(2);
  const [message, setMessage] = useState("");

  // Seçilen oda
  const [selectedRoom, setSelectedRoom] = useState(null);

  // Misafir bilgileri
  const [guestName, setGuestName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Rezervasyon durumları
  const [submitting, setSubmitting] = useState(false);
  const [bookingStatus, setBookingStatus] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("hotel");
  const [selectedExtras, setSelectedExtras] = useState([]);

  const todayDate = new Date();
  const today = [
    todayDate.getFullYear(),
    String(todayDate.getMonth() + 1).padStart(2, "0"),
    String(todayDate.getDate()).padStart(2, "0")
  ].join("-");

  // PostgreSQL verilerini Express API üzerinden al
  useEffect(() => {
    const controller = new AbortController();

    async function fetchRooms() {
      try {
        const response = await fetch(
          `${API_URL}/api/rooms`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Odalar alınamadı.");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Geçersiz oda verisi.");
        }

        setRooms(data);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError("Sunucu bağlantısı kurulamadı.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchRooms();

    return () => controller.abort();
  }, []);

  // Oda secildiginde veya ozet asamasina gecildiginde ilgili bolume git.
  useEffect(() => {
    if (selectedRoom) {
      document.getElementById("reservation-form")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  }, [selectedRoom, checkoutOpen]);

  // Kişi kapasitesine ve arama sonucuna göre odaları göster
  const filteredRooms = (availableRooms ?? rooms).filter(
    (room) => room.capacity >= Number(guests)
  );
  const availableTypeCount = availableRooms?.filter((room) => Number(room.available_count) > 0).length ?? 0;
  const nights = countNights(checkIn, checkOut);
  const nightlyPrice = Number(selectedRoom?.price ?? 0);
  const quote = quoteReservation({ checkIn, checkOut, guests, nightlyPrice, selectedExtras });
  const totalPrice = quote.valid ? quote.total : nightlyPrice * nights;

  // Arama kriteri değişirse önceki müsaitlik sonuçlarını geçersiz kıl
  function resetAvailability() {
    searchVersion.current += 1;
    setSearching(false);
    setAvailableRooms(null);
    setSelectedRoom(null);
    setBookingStatus(null);
    setCheckoutOpen(false);
    setPaymentMethod("hotel");
    setSelectedExtras([]);
    setMessage("");
  }

  // PostgreSQL'den tarihe göre gerçekten müsait odaları sorgula
  async function searchRooms(event) {
    event.preventDefault();

    if (!checkIn || !checkOut) {
      setMessage("Lütfen giriş ve çıkış tarihlerini seçiniz.");
      return;
    }

    if (checkIn < today || checkOut <= checkIn) {
      setMessage("Lütfen geçerli tarihler seçiniz.");
      return;
    }

    const currentSearch = ++searchVersion.current;
    setSearching(true);
    setMessage("");
    setAvailableRooms(null);
    setSelectedRoom(null);
    setBookingStatus(null);
    setCheckoutOpen(false);

    try {
      const params = new URLSearchParams({
        checkIn,
        checkOut,
        guests: String(guests),
        includeUnavailable: "1"
      });

      const response = await fetch(`${API_URL}/api/availability?${params}`);
      const data = await response.json();
      if (currentSearch !== searchVersion.current) return;

      if (!response.ok) {
        throw new Error(data.message || "Müsaitlik kontrolü başarısız.");
      }

      if (!Array.isArray(data)) {
        throw new Error("Geçersiz API yanıtı.");
      }

      setAvailableRooms(data);
      setMessage(
        data.filter((room) => Number(room.available_count) > 0).length === 0
          ? "Seçtiğiniz tarihlerde boş oda yok. Dolu odaları inceleyebilir veya tarihleri değiştirebilirsiniz."
          : `${data.filter((room) => Number(room.available_count) > 0).length} müsait oda tipi bulundu!`
      );

      document.getElementById("rooms")?.scrollIntoView({
        behavior: "smooth"
      });
    } catch (err) {
      if (currentSearch === searchVersion.current) {
        setAvailableRooms(null);
        setMessage(err.message || "Müsaitlik sorgusu başarısız oldu.");
      }
    } finally {
      if (currentSearch === searchVersion.current) {
        setSearching(false);
      }
    }
  }

  // Oda seçimi
  function selectRoom(room) {
    if (availableRooms === null || searching || Number(room.available_count) < 1) return;
    setSelectedRoom(room);
    setBookingStatus(null);
    setCheckoutOpen(false);
    setPaymentMethod("hotel");
    setSelectedExtras([]);
    setMessage("");
  }

  // Once misafir bilgilerini kontrol edip ozet sayfasini goster.
  function prepareCheckout(event) {
    event.preventDefault();

    if (!selectedRoom || availableRooms === null) return;
    if (!checkIn || !checkOut || checkIn < today || nights < 1) {
      setBookingStatus({
        type: "error",
        message: "Lütfen geçerli konaklama tarihleri seçiniz."
      });
      return;
    }
    if (Number(guests) > Number(selectedRoom.capacity)) {
      setBookingStatus({
        type: "error",
        message: "Seçilen oda kişi sayısına uygun değil."
      });
      return;
    }

    setBookingStatus(null);
    setCheckoutOpen(true);
  }

  // Rezervasyonu backend'e gönder
  async function createReservation(event) {
    event.preventDefault();

    if (!selectedRoom || availableRooms === null || !checkoutOpen || submitting) return;

    if (
      !checkIn ||
      !checkOut ||
      checkIn < today ||
      checkOut <= checkIn
    ) {
      setBookingStatus({
        type: "error",
        message: "Lütfen geçerli konaklama tarihleri seçiniz."
      });
      return;
    }

    if (Number(guests) > selectedRoom.capacity) {
      setBookingStatus({
        type: "error",
        message: "Seçilen oda kişi sayısına uygun değil."
      });
      return;
    }

    setSubmitting(true);
    setBookingStatus(null);

    try {
      // Uye girisi varsa rezervasyonu JWT ile hesabina bagla;
      // misafir rezervasyonu ise mevcut endpoint'i kullan.
      const bookingUrl = customerSession
        ? `${API_URL}/api/customer/reservations`
        : `${API_URL}/api/reservations`;
      const response = await fetch(
        bookingUrl,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(customerSession ? { Authorization: `Bearer ${customerSession.token}` } : {})
          },
          body: JSON.stringify({
            guestName: guestName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            roomTypeId: selectedRoom.id,
            guests: Number(guests),
            checkIn,
            checkOut,
            selectedExtras
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Rezervasyon oluşturulamadı."
        );
      }

      setBookingStatus({
        type: "success",
        message:
          `Rezervasyon #${data.reservationId} oluşturuldu! ` +
          `Oda: ${data.roomNumber} | Toplam: ${money(data.totalPrice)}. ` +
          "Rezervasyonunuz onay bekliyor. " +
          "Bu ekranda herhangi bir ödeme alınmadı."
      });

      // Ayni tarihler icin yeniden arama yapilmadan rezervasyon tekrarlanmasin.
      setAvailableRooms(null);

    } catch (err) {
      setBookingStatus({
        type: "error",
        message: err.message
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (customerAuthOpen) {
    return <CustomerAuth
      onBack={() => {
        setCustomerAuthOpen(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
      onLoggedIn={(session) => {
        setCustomerSession(session);
        setGuestName(session.user.fullName);
        setEmail(session.user.email);
        setCustomerAuthOpen(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    />;
  }

  if (myReservationsOpen && customerSession) {
    return <MyReservations
      session={customerSession}
      onBack={() => {
        setMyReservationsOpen(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
      onSessionExpired={() => {
        setMyReservationsOpen(false);
        setCustomerSession(null);
        setCustomerAuthOpen(true);
      }}
    />;
  }

  if (adminOpen) {
    return <AdminDashboard onBack={() => {
      setAdminOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }} />;
  }

  return (
    <div className="app">

      {/* Üst menü */}
      <header className="navbar">
        <a href="#home" className="logo">
          NOVA<span>STAY</span>
        </a>

        <nav>
          <a href="#home">Ana Sayfa</a>
          <a href="#rooms">Odalarımız</a>
          <a href="#about">Hakkımızda</a>
          <a href="#admin" onClick={(event) => {
            event.preventDefault();
            setAdminOpen(true);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}>Yönetim</a>
          {customerSession ? (
            <>
              <span className="ns-customer-name" title={customerSession.user.fullName}>
                Merhaba, {customerSession.user.fullName.split(" ")[0]}
              </span>
              <button type="button" className="ns-account-logout" onClick={() => {
                setMyReservationsOpen(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}>Rezervasyonlarım</button>
              <button type="button" className="ns-account-logout" onClick={() => {
                setMyReservationsOpen(false);
                setCustomerSession(null);
                setGuestName("");
                setEmail("");
              }}>Çıkış Yap</button>
            </>
          ) : (
            <a href="#account" onClick={(event) => {
              event.preventDefault();
              setCustomerAuthOpen(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}>Giriş / Kayıt</a>
          )}
        </nav>

        <a href="#booking" className="nav-button">
          Rezervasyon Yap
        </a>
      </header>

      {/* Ana sayfa */}
      <section className="hero" id="home">
        <div className="hero-content">
          <p className="eyebrow">NOVA STAY HOTEL</p>

          <h1>
            Konforun yeni
            <br />
            adresini keşfedin.
          </h1>

          <p>
            Modern tasarım, eşsiz konfor ve unutulmaz
            bir konaklama deneyimi.
          </p>

          <a href="#rooms" className="hero-button">
            Odaları Keşfet
          </a>
        </div>
      </section>

{/* Sanal otel deneyimi */}
<HotelEntrance
        apiUrl={API_URL}
        initialCheckIn={checkIn}
        initialCheckOut={checkOut}
        initialGuests={guests}
        onRoomsFound={({ checkIn: arrival, checkOut: departure, guests: count, rooms: foundRooms }) => {
          searchVersion.current += 1;
          setSearching(false);
          setCheckIn(arrival);
          setCheckOut(departure);
          setGuests(count);
          setAvailableRooms(foundRooms);
          setSelectedRoom(null);
          setBookingStatus(null);
          setMessage(`${foundRooms.length} müsait oda tipi bulundu!`);
        }}
      />

      {/* Tarih ve kişi seçimi */}
      <section className="booking-section" id="booking">
        <form className="booking-form" onSubmit={searchRooms}>

          <div className="form-field">
            <label htmlFor="check-in">Giriş Tarihi</label>
            <input
              id="check-in"
              type="date"
              value={checkIn}
              min={today}
              onChange={(e) => {
                const nextDate = e.target.value;
                setCheckIn(nextDate);
                if (checkOut && checkOut <= nextDate) setCheckOut("");
                resetAvailability();
              }}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="check-out">Çıkış Tarihi</label>
            <input
              id="check-out"
              type="date"
              value={checkOut}
              min={checkIn || today}
              onChange={(e) => {
                setCheckOut(e.target.value);
                resetAvailability();
              }}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="guest-count">Misafir Sayısı</label>
            <select
              id="guest-count"
              value={guests}
              onChange={(e) => {
                setGuests(Number(e.target.value));
                resetAvailability();
              }}
            >
              <option value="1">1 Kişi</option>
              <option value="2">2 Kişi</option>
              <option value="3">3 Kişi</option>
              <option value="4">4 Kişi</option>
            </select>
          </div>

          <button
            type="submit"
            className="search-button"
            disabled={searching}
          >
            {searching ? "Odalar Kontrol Ediliyor..." : "Oda Ara"}
          </button>
        </form>

        {message && (
          <p className="search-message">{message}</p>
        )}
      </section>

      {/* Odalar */}
      <section className="rooms-section" id="rooms">
        <p className="section-label">KONAKLAMA</p>
        <h2>Size Özel Odalarımız</h2>

        <p className="section-description">
          İhtiyaçlarınıza uygun odalarımızı keşfedin.
        </p>

        {loading && <p>Odalar yükleniyor...</p>}

        {error && (
          <p role="alert" className="search-message">
            {error}
          </p>
        )}

        {!loading && !error &&
          filteredRooms.length === 0 && (
            <p>Bu kriterlere uygun oda tipi bulunamadı.</p>
          )}

        {!loading && !error && (
          <div className="room-grid">
            {filteredRooms.map((room) => (
              <article className="room-card" key={room.id}>
                <img src={room.image} alt={room.name} />

                <div className="room-info">
                  <span className="capacity">
                    {room.capacity} kişiye kadar
                  </span>

                  <h3>{room.name}</h3>
                  <p>{room.description}</p>

                  <div className="room-footer">
                    <div>
                      <strong>
                        {room.price.toLocaleString("tr-TR")} TL
                      </strong>
                      <small> / gece</small>
                    </div>

                    <button
                      type="button"
                      disabled={availableRooms === null || searching}
                      onClick={() => selectRoom(room)}
                    >
                      {availableRooms === null ? "Önce Oda Ara" : Number(room.available_count) < 1 ? "Müsait Değil" : "Rezervasyon Yap"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Misafir bilgileri ve odeme secimi adimlari */}
      {selectedRoom && (
        <section className="reservation-section" id="reservation-form">
          {!checkoutOpen ? (
            <div className="reservation-panel">
              <p className="section-label">ADIM 1 / 2 — MİSAFİR BİLGİLERİ</p>
              <h2>Rezervasyonunuzu Tamamlayın</h2>
              <p className="selected-room-text">
                Seçilen oda: <strong>{selectedRoom.name}</strong>
              </p>
              <p className="reservation-dates">
                {displayDate(checkIn)} — {displayDate(checkOut)} · {nights} gece
              </p>

              <form className="reservation-fields" onSubmit={prepareCheckout}>
                <div className="form-field">
                  <label htmlFor="full-name">Ad Soyad</label>
                  <input
                    id="full-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Adınız ve soyadınız"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    readOnly={Boolean(customerSession)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="email">E-posta</label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="ornek@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    readOnly={Boolean(customerSession)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="phone">Telefon</label>
                  <input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="05XX XXX XX XX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <button type="submit" className="search-button reservation-submit">
                  Özete ve Ödeme Seçimine Geç
                </button>
              </form>

              {bookingStatus?.type === "error" && (
                <p role="alert" className="booking-error">
                  {bookingStatus.message}
                </p>
              )}
            </div>
          ) : (
            <div className="checkout-panel">
              <div className="checkout-heading">
                <p className="section-label">ADIM 2 / 2 — REZERVASYON ÖZETİ</p>
                <h2>Konaklamanızı Onaylayın</h2>
                <p>Bilgileri kontrol edin ve ödeme tercihinizi seçin.</p>
              </div>

              <div className="checkout-grid">
                <div className="checkout-card">
                  <h3>Konaklama Özeti</h3>
                  <div className="checkout-detail">
                    <span>Oda tipi</span><strong>{selectedRoom.name}</strong>
                  </div>
                  <div className="checkout-detail">
                    <span>Giriş</span><strong>{displayDate(checkIn)}</strong>
                  </div>
                  <div className="checkout-detail">
                    <span>Çıkış</span><strong>{displayDate(checkOut)}</strong>
                  </div>
                  <div className="checkout-detail">
                    <span>Misafir</span><strong>{guests} kişi</strong>
                  </div>
                  <div className="checkout-detail">
                    <span>Rezervasyon sahibi</span><strong>{guestName}</strong>
                  </div>
                  <div className="checkout-divider" />
                  <div className="checkout-detail">
                    <span>Gecelik ücret</span><strong>{money(nightlyPrice)}</strong>
                  </div>
                  <div className="checkout-detail">
                    <span>Konaklama</span><strong>{nights} gece</strong>
                  </div>
                  <BookingExtras key={selectedRoom.id} checkIn={checkIn} checkOut={checkOut} guests={guests} nightlyPrice={nightlyPrice} initialSelected={selectedExtras} onChange={setSelectedExtras} />
                  <div className="checkout-total">
                    <span>Tahmini toplam tutar</span>
                    <strong>{money(totalPrice)}</strong>
                  </div>
                  <p className="checkout-hint">
                    Nihai rezervasyon tutarı sunucu tarafından hesaplanır.
                  </p>
                </div>

                <div className="checkout-card">
                  <h3>Ödeme Tercihi</h3>
                  <p className="checkout-subtitle">
                    Bu aşama bir eğitim projesi demosudur. Gerçek ödeme alınmaz.
                  </p>

                  <form className="checkout-payment-form" onSubmit={createReservation}>
                    <label className={`checkout-option ${paymentMethod === "hotel" ? "is-selected" : ""}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="hotel"
                        checked={paymentMethod === "hotel"}
                        disabled={bookingStatus?.type === "success"}
                        onChange={() => setPaymentMethod("hotel")}
                      />
                      <span>
                        <strong>Otelde Öde</strong>
                        <small>Rezervasyonu oluştur, ödemeyi otelde yap.</small>
                      </span>
                    </label>
                    <label className={`checkout-option ${paymentMethod === "demo" ? "is-selected" : ""}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="demo"
                        checked={paymentMethod === "demo"}
                        disabled={bookingStatus?.type === "success"}
                        onChange={() => setPaymentMethod("demo")}
                      />
                      <span>
                        <strong>Online Ödeme (Demo)</strong>
                        <small>Kart bilgisi alınmaz, para çekilmez.</small>
                      </span>
                    </label>

                    <p className="checkout-disclaimer">
                      Ödeme tercihi şimdilik yalnızca arayüzde gösterilir;
                      veritabanına kaydedilmez. Online ödeme gerçek bir işlem değildir.
                    </p>

                    {bookingStatus?.type !== "success" && (
                      <button
                        type="submit"
                        className="search-button checkout-submit"
                        disabled={submitting}
                      >
                        {submitting ? "Rezervasyon Oluşturuluyor..." : "Rezervasyonu Onayla"}
                      </button>
                    )}
                  </form>

                  {bookingStatus && (
                    <p
                      role={bookingStatus.type === "error" ? "alert" : "status"}
                      className={bookingStatus.type === "success" ? "booking-success" : "booking-error"}
                    >
                      {bookingStatus.message}
                    </p>
                  )}
                  {bookingStatus?.type === "success" && customerSession && (
                    <button type="button" className="checkout-back" onClick={() => {
                      setMyReservationsOpen(true);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}>Rezervasyonlarımı Gör →</button>
                  )}

                  {bookingStatus?.type !== "success" && (
                    <button
                      type="button"
                      className="checkout-back"
                      disabled={submitting}
                      onClick={() => {
                        setCheckoutOpen(false);
                        setBookingStatus(null);
                      }}
                    >
                      ← Misafir Bilgilerini Düzenle
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Footer */}
      <footer id="about">
        <h2>NOVASTAY</h2>
        <p>Konforun ve huzurun buluşma noktası.</p>
        <small>© 2026 Nova Stay Hotel</small>
      </footer>

    </div>
  );
}

export default App;
