// src/lib/home-address.ts
// A home's street, postal code and town (the owner's side, 2026-12-31).
// The street is optional: without it the page and its map show only the
// area. People often put the postal code into the wrong field ("71229
// Leonberg" as the city, "67678" as the street), and the map lookup then
// finds nothing, so it's moved to where it belongs.

export type HomeAddress = { street: string | null; postalCode: string | null; city: string };

export function tidyHomeAddress(given: { street?: string | null; postalCode?: string | null; city?: string | null }): HomeAddress {
  const clean = (text: string | null | undefined) => (text ?? "").trim().replace(/\s+/g, " ");
  let [street, city] = [clean(given.street), clean(given.city)];
  let postalCode = /^\d{5}$/.test(clean(given.postalCode)) ? clean(given.postalCode) : null;

  // "71229 Leonberg", "D-71229 Leonberg", "Leonberg 71229"
  const inCity = /^(?:D-?\s?)?(\d{5})[\s,]+(\D.*)$/i.exec(city);
  const afterCity = /^(\D+?)[\s,]+(\d{5})$/.exec(city);
  if (inCity) [postalCode, city] = [postalCode ?? inCity[1], inCity[2]];
  else if (afterCity) [postalCode, city] = [postalCode ?? afterCity[2], afterCity[1]];

  // "67678", or the whole address: "Hauptstr. 5, 67678 Mehlingen"
  const inStreet = /^(.*?)[\s,]*\b(\d{5})\b.*$/.exec(street);
  if (inStreet) [street, postalCode] = [inStreet[1], postalCode ?? inStreet[2]];
  // The town again instead of a street.
  if (street.toLowerCase() === city.toLowerCase()) street = "";
  return { street: street || null, postalCode, city };
}

/** "Hauptstr. 5, 67678 Mehlingen", or what there is of it. */
export function addressLine({ street, postalCode, city }: HomeAddress): string {
  return [street, [postalCode, city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

/** How exact it is: a house, a street, or only the area. */
export function addressPrecision({ street }: Pick<HomeAddress, "street">): "house" | "street" | "area" {
  if (!street) return "area";
  return /\d/.test(street) ? "house" : "street";
}
