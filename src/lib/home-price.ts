// src/lib/home-price.ts
// How a home's price is written. A home posted at €0 or €1 has no real
// price: the form insists on a number, so landlords who'd rather be asked
// type 1. "€1 / mo" looked like a mistake or a scam on the homepage, so
// those say "Price on request" instead (the owner's side, 2026-12-29).

/** True when the number typed in isn't a real price. */
export function isPriceOnRequest(price: number): boolean {
  return price <= 1;
}
