// src/lib/sort-homes.ts
// The orders someone can pick on Homes (the owner's side, 2026-12-31, as on
// Cars). Without one: newest first, near "my base" and favorites before the
// rest. A home without a real price or size goes last in that order.

import { isPriceOnRequest } from "@/lib/home-price";
import type { Listing } from "@/lib/types";

export const HOME_SORTS = ["price_low", "price_high", "size_large"] as const;
export type HomeSort = (typeof HOME_SORTS)[number];

export function isHomeSort(value: unknown): value is HomeSort {
  return (HOME_SORTS as readonly unknown[]).includes(value);
}

export function sortHomes(homes: Listing[], sort: HomeSort): Listing[] {
  // Smaller comes first; null comes last.
  const rank = (home: Listing): number | null => {
    if (sort === "size_large") return home.sizeSqm && -home.sizeSqm;
    if (isPriceOnRequest(home.priceEurMonth)) return null;
    return sort === "price_low" ? home.priceEurMonth : -home.priceEurMonth;
  };
  return [...homes].sort((a, b) => (rank(a) ?? Infinity) - (rank(b) ?? Infinity) || 0);
}
