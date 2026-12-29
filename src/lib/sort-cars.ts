// src/lib/sort-cars.ts
// The orders someone can pick on the Cars page (the owner's ask,
// 2026-12-29). Without one, the page keeps its own order: sellers mixed
// (mix-sellers.ts), favorites and nearby cars first. A car that doesn't
// say its price, year or mileage goes last in that order, not first.

import type { Listing } from "@/lib/types";

export const CAR_SORTS = ["price_low", "price_high", "newest", "year_new", "mileage_low"] as const;
export type CarSort = (typeof CAR_SORTS)[number];

export function isCarSort(value: unknown): value is CarSort {
  return (CAR_SORTS as readonly unknown[]).includes(value);
}

export function sortCars(cars: Listing[], sort: CarSort): Listing[] {
  // Smaller comes first; null comes last.
  const rank = (car: Listing): number | null => {
    // $0 or $1 is typed in when there's no real price.
    const price = car.priceEurMonth > 1 ? car.priceEurMonth : null;
    switch (sort) {
      case "price_low":
        return price;
      case "price_high":
        return price && -price;
      case "newest":
        return -Date.parse(car.createdAt);
      case "year_new":
        return car.year && -car.year;
      case "mileage_low":
        return car.mileageKm;
    }
  };
  return [...cars].sort((a, b) => (rank(a) ?? Infinity) - (rank(b) ?? Infinity) || 0);
}
