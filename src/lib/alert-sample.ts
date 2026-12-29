// src/lib/alert-sample.ts
// The example alert email in Admin → Email check (2026-12-29), made from
// ads that are live right now. Its unsubscribe links belong to nobody.

import { alertEmail } from "@/lib/alert-email";
import { getActiveListings } from "@/lib/listings";

const NOBODY = "00000000-0000-0000-0000-000000000000";

export async function sampleAlert() {
  const [cars, homes] = await Promise.all([getActiveListings("car"), getActiveListings("rental")]);
  const withPhoto = cars.filter((car) => car.photos.length > 0);
  const listings = withPhoto.slice(0, 3);
  const cheaper = withPhoto[3] ?? homes.find((home) => home.photos.length > 0 && home.priceEurMonth > 1);
  if (listings.length === 0 && !cheaper) return null;
  return alertEmail(
    {
      searches: listings.length > 0 ? [{ id: NOBODY, kind: "car", filters: { bases: ["Stuttgart"] }, listings }] : [],
      drops: cheaper ? [{ listing: cheaper, before: Math.round((cheaper.priceEurMonth * 1.08) / 100) * 100 }] : [],
      gone: [],
    },
    "en",
    NOBODY,
  );
}
