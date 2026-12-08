import { useMemo, useState } from 'react';
import { EXTRA_CATALOG, formatTRY, quoteReservation } from './bookingExtras.js';
import './BookingExtras.css';

/**
 * Drop-in presentational block for the checkout screen.
 * This does NOT save the extras or charge a customer: parent receives selected
 * IDs through onChange; the server must price/validate them separately.
 */
export default function BookingExtras({ checkIn, checkOut, guests, nightlyPrice, onChange, initialSelected = [] }) {
  const [selected, setSelected] = useState(() => [...initialSelected]);
  const quote = useMemo(() => quoteReservation({ checkIn, checkOut, guests, nightlyPrice, selectedExtras: selected }), [checkIn, checkOut, guests, nightlyPrice, selected]);
  const toggle = id => {
    const next = selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id];
    setSelected(next);
    onChange?.(next);
  };
  return (
    <section className="nova-extras" aria-labelledby="nova-extras-heading">
      <div className="nova-extras-heading"><span className="nova-extras-kicker">KONAKLAMANIZI KİŞİSELLEŞTİRİN</span><h3 id="nova-extras-heading">Ek hizmetler</h3><p>Tercihlerinizi seçin, tahmini toplamı anında görün.</p></div>
      <div className="nova-extras-options">
        {EXTRA_CATALOG.map(e => <label className={`nova-extra ${selected.includes(e.id) ? 'is-selected' : ''}`} key={e.id}>
          <input type="checkbox" checked={selected.includes(e.id)} onChange={() => toggle(e.id)} aria-label={e.label} />
          <span className="nova-extra-description"><strong>{e.label}</strong><small>{e.description}</small></span>
          <span className="nova-extra-price">{formatTRY(e.price)}</span>
        </label>)}
      </div>
      <div className="nova-extras-summary" aria-live="polite" aria-atomic="true">
        <h4>Tahmini ücret özeti</h4>
        {!quote.valid ? <p role="status">{quote.message}</p> : <>
          <div><span>{quote.nights} gece × {formatTRY(nightlyPrice)}</span><strong>{formatTRY(quote.roomTotal)}</strong></div>
          {quote.lines.map(l => <div key={l.id}><span>{l.label}{l.quantity > 1 ? ` × ${l.quantity}` : ''}</span><strong>{formatTRY(l.total)}</strong></div>)}
          <div className="nova-extras-total"><span>Tahmini toplam</span><strong>{formatTRY(quote.total)}</strong></div>
        </>}
        <small className="nova-extras-disclaimer">Demo fiyatlandırmasıdır. Kesin tutar, müsaitlik ve ek hizmetler sunucuda doğrulanmadan rezervasyon kaydedilmemelidir.</small>
      </div>
    </section>
  );
}
