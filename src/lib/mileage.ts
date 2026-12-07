// src/lib/mileage.ts
// A car's mileage is stored once, in km (car_details.mileage_km), plus
// the unit it was listed in (mileage_unit, 2026-12-07 — Terry: dealers
// such as UCG list every car in miles, even EU-spec cars, so their ads
// must show their own miles figure, not a converted km one). These turn
// the stored km back into what the lister typed.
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

/** "28,400 mi", or with `both` "28,400 mi (45,705 km)" — the other unit
 * in brackets, for the car's own page. */
export function formatMileage(km: number, unit: MileageUnit, both = false): string {
  const main = `${number.format(inUnit(km, unit))} ${unit}`;
  if (!both) return main;
  const other: MileageUnit = unit === "mi" ? "km" : "mi";
  return `${main} (${number.format(inUnit(km, other))} ${other})`;
}
