"use strict";
// Prices are demonstration amounts in TRY. NEVER accept monetary amounts from the browser.
const SERVICES = Object.freeze({
  breakfast: { id:"breakfast", label:"Kahvaltı", unit:"guestNight", price:320 },
  airportTransfer: { id:"airportTransfer", label:"Havalimanı transferi", unit:"booking", price:950 },
  lateCheckout: { id:"lateCheckout", label:"Geç çıkış talebi", unit:"booking", price:600 }
});
function quoteExtras(input, guests, nights, nightlyPrice) {
  if (!Array.isArray(input) || input.length > 3 || input.some(id => typeof id !== "string" || !SERVICES[id]) || new Set(input).size !== input.length) {
    return null;
  }
  if (!Number.isInteger(guests) || guests < 1 || !Number.isInteger(nights) || nights < 1 || !Number.isFinite(Number(nightlyPrice)) || Number(nightlyPrice) < 0) return null;
  const lines = input.map(id => {
    const e = SERVICES[id];
    const quantity = e.unit === 'guestNight' ? guests * nights : 1;
    return { id, label:e.label, unit:e.unit, unitPrice:e.price, quantity, total:e.price * quantity };
  });
  const extrasTotal = lines.reduce((acc, line) => acc + line.total, 0);
  const roomTotal = Math.round(Number(nightlyPrice) * nights * 100) / 100;
  return {roomTotal, extrasTotal, total:Math.round((roomTotal + extrasTotal) * 100) / 100, lines};
}
module.exports = { SERVICES, quoteExtras };
