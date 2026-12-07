import { useEffect, useRef, useState } from "react";
import "./HotelEntrance.css";
import HotelReception from "./HotelReception";

const ASSET_BASE = `${import.meta.env.BASE_URL}entrance/`;
const getLocalHour = () => new Date().getHours();
const getAutomaticMode = (hour) => (hour >= 7 && hour < 19 ? "day" : "evening");
const modeName = (mode) => (mode === "day" ? "Gündüz" : "Akşam");

export default function HotelEntrance({ onRoomsFound, initialCheckIn, initialCheckOut, initialGuests, apiUrl }) {
  const [stage, setStage] = useState("closed");
  const [choice, setChoice] = useState("auto");
  const [localHour, setLocalHour] = useState(getLocalHour);
  const timer = useRef(null);
  const closeRef = useRef(null);
  const enterRef = useRef(null);
  const mode = choice === "auto" ? getAutomaticMode(localHour) : choice;
  const isEvening = mode === "evening";
  const modalIsOpen = stage !== "closed";

  useEffect(() => {
    const updateClock = () => setLocalHour(getLocalHour());
    const clockTimer = window.setInterval(updateClock, 60_000);
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      window.clearInterval(clockTimer);
      document.removeEventListener("visibilitychange", updateClock);
    };
  }, []);

  const exitHotel = (restoreFocus = true) => {
    window.clearTimeout(timer.current);
    timer.current = null;
    setStage("closed");
    if (restoreFocus) window.requestAnimationFrame(() => enterRef.current?.focus());
  };

  const enterHotel = () => {
    if (stage !== "closed") return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduceMotion) {
      setStage("lobby");
      return;
    }
    setStage("opening");
    timer.current = window.setTimeout(() => setStage("lobby"), 1950);
  };

  useEffect(() => {
    if (!modalIsOpen) return undefined;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const handleEscape = (event) => {
      if (event.key === "Escape") exitHotel();
      if (event.key === "Tab") {
        // Keep keyboard focus inside the modal while the virtual tour is visible.
        const modal = document.querySelector(".nse-overlay");
        const tabbables = Array.from(modal?.querySelectorAll("button:not([disabled]), a[href]") ?? []);
        if (!tabbables.length) return;
        const first = tabbables[0];
        const last = tabbables[tabbables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [modalIsOpen]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const viewAvailableRooms = (selection) => {
    onRoomsFound?.(selection);
    exitHotel(false);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById("rooms")?.scrollIntoView({
          behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth"
        });
      });
    });
  };

  const switcher = (inside = false) => (
    <div className={`nse-time-switch${inside ? " nse-time-switch--overlay" : ""}`} role="group" aria-label="Otel girişinin gün ve akşam görünümü">
      {[ ["auto", "Otomatik"], ["day", "Gündüz"], ["evening", "Akşam"] ].map(([value, label]) => (
        <button key={value} type="button" aria-pressed={choice === value} className={choice === value ? "nse-time-selected" : ""} onClick={() => setChoice(value)}>{label}</button>
      ))}
    </div>
  );

  return (
    <section className={`nse nse--${mode}`} id="virtual-hotel" aria-label="NOVA STAY sanal otel deneyimi">
      <div className="nse-intro">
        <span className="nse-eyebrow">NOVA STAY EXPERIENCE</span>
        <h2>Kapılarımız size açık.</h2>
        <p>Gün ışığında ferah, akşamları sıcak ve huzurlu. Otelimizin girişinden başlayarak keşfedin veya hemen rezervasyona geçin.</p>
        <div className="nse-small-detail" aria-hidden="true"><span>✦</span> ZARİF DETAYLAR <span>✦</span> SAKİN BİR KARŞILAMA</div>
        <div className="nse-mode-title">Giriş görünümü · {choice === "auto" ? `Otomatik (${modeName(mode)})` : modeName(mode)}</div>
        {switcher()}
        <div className="nse-actions">
          <button className="nse-primary" ref={enterRef} type="button" onClick={enterHotel}>✧ Otelin Kapısını Aç</button>
          <a className="nse-secondary" href="#booking">Hızlı Rezervasyon</a>
        </div>
        <span className="nse-hint">Gün görünümü 07.00–18.59 · Akşam görünümü 19.00–06.59 · Cihazınızın yerel saatine göre</span>
      </div>

      <button className="nse-preview" onClick={enterHotel} type="button" aria-label="NOVA STAY otel girişini aç">
        <img src={`${ASSET_BASE}${mode}-closed.webp`} alt="Bej taş kemer, bronz cam kapı, iki zeytin ağacı ve NOVA STAY otel tabelası" />
        <span className="nse-preview-tag">{isEvening ? "✦ AKŞAM IŞIKLARI" : "☼ GÜNDÜZ IŞIĞI"}</span>
        <span className="nse-preview-caption">NOVA STAY <span>·</span> SANAL GİRİŞ</span>
      </button>

      {stage !== "closed" && (
        <div className="nse-overlay" role="dialog" aria-modal="true" aria-label="NOVA STAY sanal otel turu">
          <div className="nse-tour">
            <button type="button" className="nse-close" onClick={exitHotel} ref={closeRef} aria-label="Sanal turu kapat">✕ <span>Turu Kapat</span></button>
            <div className="nse-tour-visual">
              <img key={`${mode}-${stage}`} src={`${ASSET_BASE}${mode}-${stage === "opening" ? "opening.gif" : "open.webp"}`} alt={stage === "opening" ? "NOVA STAY otelinin cam kapıları yavaşça iki yana açılıyor" : "Açık cam kapıların arkasında aydınlık otel resepsiyonu"} />
              <span className="nse-tour-mark">NOVA STAY · {modeName(mode).toUpperCase()}</span>
              <div className="nse-lantern-glow" aria-hidden="true" />
            </div>
            <div className="nse-tour-info" aria-live="polite">
              {stage === "opening" ? (
                <>
                  <span className="nse-eyebrow">SANAL OTEL TURU · GİRİŞ</span>
                  <h3>Kapılar açılıyor…</h3>
                  <p>Zeytin ağaçlarının arasından resepsiyona doğru ilerliyorsunuz.</p>
                  <div className="nse-progress" aria-hidden="true"><span /></div>
                </>
              ) : (
                <>
                  <HotelReception
                    apiUrl={apiUrl}
                    initialCheckIn={initialCheckIn}
                    initialCheckOut={initialCheckOut}
                    initialGuests={initialGuests}
                    onRoomsFound={viewAvailableRooms}
                  />
                  <div className="nse-actions nse-tour-actions">
                    <a className="nse-secondary" href="#booking" onClick={() => exitHotel(false)}>Hızlı Rezervasyon</a>
                  </div>
                </>
              )}
              <div className="nse-mode-title">Ortam ışığını değiştir</div>
              {switcher(true)}
              <span className="nse-hint">Aynı otel, aynı rezervasyon sistemi. Bu ekran sadece keşfi kolaylaştırır.</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
