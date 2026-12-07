// src/lib/mileage.ts
// A car's mileage is stored once, in km (car_details.mileage_km), plus
// the unit it was entered in (mileage_unit). Shown in MILES on every car
// (Terry, 2026-12-07: "needs to be listed in miles and converted from
// Kilometers" — the site's buyers are Americans, and dealers such as UCG
// already list EU-spec cars in miles converted from km). A car entered in
// km is converted; one entered in miles shows exactly what was typed.
// The unit is still kept so the edit form shows the number as entered.
//
// Whole km back to whole miles always gives the original number (checked
// for every value up to 300,000 when this was written), so nothing drifts.

export type MileageUnit = "km" | "mi";

export const KM_PER_MILE = 1.609344;

const number = new Intl.NumberFormat("en-US");

/** The stored km for a number in either unit. */
export function toKm(value: number, unit: MileageUnit): number {
  return unit === "mi" ? Math.round(value * KM_PER_MILE) : Math.round(value);
}

/** The number to show in the lister's own unit. */
export function inUnit(km: number, unit: MileageUnit): number {
  return unit === "mi" ? Math.round(km / KM_PER_MILE) : km;
}

/** Always miles: "28,400 mi", or with `withKm` "28,400 mi (45,705 km)"
 * for the car's own page. */
export function formatMileage(km: number, withKm = false): string {
  const miles = `${number.format(inUnit(km, "mi"))} mi`;
  return withKm ? `${miles} (${number.format(km)} km)` : miles;
}
