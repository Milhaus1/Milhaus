// src/lib/car-highlights.ts
// What a car page can say at a glance that isn't a field of its own: power,
// fuel, drive, 0–60, electric range, warranty. Dealers put these in the
// title and first lines of their text ("335 HP", "xDrive", "1-Year
// Warranty Included"), where nobody saw them (the owner's side, 2026-12-30:
// the page was "a little boring"). Only what the seller literally wrote is
// used; anything unclear is left out, because a wrong fact is worse than
// none.

export type Fuel = "electric" | "plugin" | "mildHybrid" | "hybrid" | "diesel" | "gasoline";
export type Drive = "awd" | "rwd" | "fwd";

export type CarHighlights = {
  power: string | null;
  fuel: Fuel | null;
  drive: Drive | null;
  /** Seconds to 60 mph. */
  zeroToSixty: string | null;
  /** Miles, electric cars. */
  rangeMiles: number | null;
  warrantyYears: number | null;
};

// In this order: a "Plug-in Hybrid" or "Mild Hybrid Petrol" is also a
// hybrid and has petrol in it.
const FUELS: [Fuel, RegExp][] = [
  ["plugin", /plug-?\s?in\b|\bPHEV\b|\beHybrid\b/i],
  ["mildHybrid", /\b(mild|MHEV)[- ]?hybrid\b|\bMHEV\b/i],
  ["hybrid", /\bhybrid\b/i],
  ["electric", /\b(all|fully|100%)[- ]electric\b|\bbattery[- ]electric\b|\belectric (suv|car|vehicle|motor)\b|\bBEV\b/i],
  ["diesel", /\bdiesel\b|\bTDI\b/i],
  ["gasoline", /\b(petrol|gasoline|benzin)\b|\bT?F?SI\b/i],
];
const DRIVES: [Drive, RegExp][] = [
  ["awd", /\b(all|four)[- ]wheel[- ]drive\b|\bAWD\b|\b4WD\b|\b4x4\b|\bxDrive|\b4MATIC\b|\bquattro\b|\b4MOTION\b/i],
  ["rwd", /\brear[- ]wheel[- ]drive\b|\bRWD\b/i],
  ["fwd", /\bfront[- ]wheel[- ]drive\b|\bFWD\b/i],
];

export function carHighlights(car: { title: string; description: string; featuresText?: string | null }): CarHighlights {
  // The seller's own summary. "Good to know" isn't read: dealers put general
  // offers there that aren't about this car.
  const text = `${car.title}\n${car.description}`;
  const all = `${text}\n${car.featuresText ?? ""}`;

  // "95 HP" next to "continuous output" is a rating of electric motors
  // that has little to do with how strong the car is.
  const powerMatch = text.match(/\b(\d{2,4})\s?(HP|PS)\b/i);
  const around = powerMatch ? text.slice(Math.max(0, powerMatch.index! - 70), powerMatch.index! + 70) : "";
  const isContinuous = /\b(continuous|nominal|rated)\b/i.test(around);
  const driveHits = DRIVES.map(([drive, pattern]) => ({ drive, at: text.search(pattern) })).filter((hit) => hit.at >= 0);
  const sprint = all.match(/\b(\d{1,2}\.\d)\s?(?:s|sec|seconds)\b[^\n]{0,12}\b0\s?[–-]\s?60\b/i) ?? all.match(/\b0\s?[–-]\s?60(?:\s?mph)?[^\n\d]{0,20}(\d{1,2}\.\d)\s?(?:s|sec|seconds)\b/i);
  const range = all.match(/\((\d{2,3}) miles\) WLTP/i) ?? all.match(/\b(\d{2,3}) miles (?:WLTP |of )?range\b/i);
  const warranty = text.match(/\b(\d)[- ]year warranty included\b/i);
  const fuel = FUELS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;

  return {
    power: powerMatch && !isContinuous ? `${powerMatch[1]} ${powerMatch[2].toUpperCase()}` : null,
    fuel,
    // Two kinds in one text: whichever the seller names first.
    drive: driveHits.sort((a, b) => a.at - b.at)[0]?.drive ?? null,
    zeroToSixty: sprint?.[1] ?? null,
    rangeMiles: range && fuel === "electric" ? Number(range[1]) : null,
    warrantyYears: warranty ? Number(warranty[1]) : null,
  };
}
