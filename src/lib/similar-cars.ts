// src/lib/similar-cars.ts
// "Similar cars" under a car (the owner's side, 2026-12-30): same body
// type, a price near this one, same make. At most two per seller while
// there's a choice, like the Cars page, so no dealer fills the row.

import { bodyTypeOf } from "@/lib/car-body-types";
import type { Listing } from "@/lib/types";

export function similarCars(car: Listing, others: Listing[], count = 4): Listing[] {
  const type = bodyTypeOf(car);
  const ranked = others
    .filter((other) => other.id !== car.id)
    .map((other) => {
      const apart = car.priceEurMonth > 0 ? Math.abs(other.priceEurMonth - car.priceEurMonth) / car.priceEurMonth : 1;
      const score =
        (type !== null && bodyTypeOf(other) === type ? 3 : 0) +
        Math.max(0, 3 - apart * 6) +
        (car.make && other.make?.toLowerCase() === car.make.toLowerCase() ? 1 : 0) +
        (other.photos.length > 0 ? 1 : 0);
      return { other, score };
    })
    .filter(({ score }) => score >= 3)
    .sort((a, b) => b.score - a.score)
    .map(({ other }) => other);

  const perSeller = new Map<string, number>();
  const picked = ranked.filter((other) => {
    const already = perSeller.get(other.ownerId) ?? 0;
    perSeller.set(other.ownerId, already + 1);
    return already < 2;
  });
  return [...picked, ...ranked.filter((other) => !picked.includes(other))].slice(0, count);
}
