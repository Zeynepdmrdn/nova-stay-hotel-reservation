import "./VirtualLobby.css";

/**
 * NOVA STAY 36. gelistirme: 2.5D lobi sahnesi.
 * Sadece gorunumu degistirir; rezervasyon API'sine dokunmaz.
 */
export default function VirtualLobby() {
  return (
    <div className="virtual-lobby">
      <div className="nova-lobby-scene" aria-hidden="true">
        <div className="nova-lobby-wall" />
        <div className="nova-lobby-floor" />
        <div className="nova-lobby-ceiling" />

        <div className="nova-lobby-sign">
          <span>NOVA STAY</span>
          <small>HOTEL &amp; RESIDENCE</small>
        </div>

        <div className="nova-lobby-light light-left" />
        <div className="nova-lobby-light light-right" />

        <div className="nova-lobby-room door-left">
          <span>101</span>
        </div>
        <div className="nova-lobby-room door-right">
          <span>201</span>
        </div>

        <div className="nova-lobby-carpet" />

        <div className="nova-lobby-counter">
          <span>RECEPTION</span>
        </div>

        <div className="nova-lobby-plant plant-left"><span /></div>
        <div className="nova-lobby-plant plant-right"><span /></div>
      </div>

      <div className="nova-lobby-info">
        <span className="nova-lobby-step">SANAL OTEL TURU / 01 — LOBİ</span>
        <h3>NOVA STAY'e Hoş Geldiniz</h3>
        <p>
          Otelimizin lobisindesiniz. Şimdi odalarımızı keşfedebilir veya
          doğrudan rezervasyon işleminize devam edebilirsiniz.
        </p>
        <div className="nova-lobby-actions">
          <a href="#rooms">Odaları Keşfet</a>
          <a href="#booking">Hızlı Rezervasyon</a>
        </div>
      </div>
    </div>
  );
}
