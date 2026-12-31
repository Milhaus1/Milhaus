// src/lib/sort-products.ts
// The orders someone can pick on Buy & Sell (the owner's side, 2026-12-31,
// as on Cars and Homes). Without one: newest first, near "my base" and
// favorites before the rest.

import type { Listing } from "@/lib/types";

export const PRODUCT_SORTS = ["price_low", "price_high"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export function isProductSort(value: unknown): value is ProductSort {
  return (PRODUCT_SORTS as readonly unknown[]).includes(value);
}

export function sortProducts(items: Listing[], sort: ProductSort): Listing[] {
  return [...items].sort((a, b) => (sort === "price_low" ? 1 : -1) * (a.priceEurMonth - b.priceEurMonth));
}
