// src/lib/similar-listings.ts
// "Similar cars / homes / items" under an ad (the owner's side,
// 2026-12-30). At most two per seller while there's a choice, like the Cars
// page, so nobody fills the row alone.

import { distanceKm } from "@/lib/bases";
import { bodyTypeOf } from "@/lib/car-body-types";
import { isPriceOnRequest } from "@/lib/home-price";
import type { Listing } from "@/lib/types";

/** 0 to 3: how close two prices are. */
function priceScore(one: Listing, other: Listing): number {
  if (one.priceEurMonth <= 1 || other.priceEurMonth <= 1) return 0;
  return Math.max(0, 3 - (Math.abs(other.priceEurMonth - one.priceEurMonth) / one.priceEurMonth) * 6);
}

function best(one: Listing, others: Listing[], score: (other: Listing) => number, count = 4): Listing[] {
  const ranked = others
    .filter((other) => other.id !== one.id)
    .map((other) => ({ other, points: score(other) + (other.photos.length > 0 ? 1 : 0) }))
    .filter(({ points }) => points >= 3)
    .sort((a, b) => b.points - a.points)
    .map(({ other }) => other);
  const perSeller = new Map<string, number>();
  const picked = ranked.filter((other) => {
    const already = perSeller.get(other.ownerId) ?? 0;
    perSeller.set(other.ownerId, already + 1);
    return already < 2;
  });
  return [...picked, ...ranked.filter((other) => !picked.includes(other))].slice(0, count);
}

/** Same body type, a price near this one, same make. */
export function similarCars(car: Listing, others: Listing[]): Listing[] {
  const type = bodyTypeOf(car);
  return best(
    car,
    others,
    (other) =>
      (type !== null && bodyTypeOf(other) === type ? 3 : 0) +
      priceScore(car, other) +
      (car.make && other.make?.toLowerCase() === car.make.toLowerCase() ? 1 : 0),
  );
}

/** Same kind (rent, sale or short stay) and close by; then price and size. */
export function similarHomes(home: Listing, others: Listing[]): Listing[] {
  return best(
    home,
    others.filter((other) => other.offerType === home.offerType),
    (other) => {
      const km =
        home.latitude != null && home.longitude != null && other.latitude != null && other.longitude != null
          ? distanceKm([home.latitude, home.longitude], [other.latitude, other.longitude])
          : null;
      const near = km !== null ? (km <= 15 ? 4 : km <= 50 ? 3 : -10) : other.city === home.city ? 4 : home.base !== null && other.base === home.base ? 3 : -10;
      return near + (isPriceOnRequest(home.priceEurMonth) ? 0 : priceScore(home, other)) + (other.bedrooms === home.bedrooms ? 1 : 0);
    },
  );
}

/** Same category; then a price near this one. */
export function similarItems(item: Listing, others: Listing[]): Listing[] {
  return best(item, others, (other) => (item.productCategory && other.productCategory === item.productCategory ? 3 : 0) + priceScore(item, other) / 3);
}
