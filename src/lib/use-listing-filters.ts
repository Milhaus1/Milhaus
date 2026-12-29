// src/lib/use-listing-filters.ts
// Applied filter state for the Homes browse page — read from the URL
// (?base=...&bedrooms=...), written in one batch by applyFilters rather
// than per-checkbox-click. That batching matches the Unified Category UX
// spec's top filter bar: dropdown clusters hold their own pending
// selections locally (see ListingsGrid) and only become "applied" (i.e.
// actually filter the grid) when the bar's single "Apply Filters" button
// is clicked.

"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AMENITY_KEYS, type AmenityKey } from "@/lib/amenities";
import { DEFAULT_RADIUS_KM, RADIUS_OPTIONS_KM } from "@/lib/bases";
import { AVAILABLE_TO_FILTER_KEYS } from "@/lib/saved-search";

// The two "Available to" values that show a badge — "everyone" is the
// unrestricted default with no badge, so there's nothing to filter to.
export { AVAILABLE_TO_FILTER_KEYS };
export type AvailableToFilterKey = (typeof AVAILABLE_TO_FILTER_KEYS)[number];

export interface ListingFiltersUpdate {
  bases?: string[];
  /** km around each picked base (2026-11-25) — 30 or 50. */
  radiusKm?: number;
  amenities?: AmenityKey[];
  minBedrooms?: number;
  /** Temporary living only (2026-11-25): sleeps at least this many. */
  minGuests?: number;
  moveIn?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  availableTo?: AvailableToFilterKey[];
}

export function useListingFilters() {
  const t = useTranslations("ListingsGrid");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Sentinel kept for callers that still want a single "no base filter"
  // label (e.g. the hero's plain-HTML search-by-base <select>, a
  // different control than the checkbox filter below).
  const ALL_BASES = t("allBases");

  const activeBases = useMemo(
    () => (searchParams.get("base") ?? "").split(",").filter(Boolean),
    [searchParams],
  );
  // How far around a picked base to look (Terry, 2026-11-25). Only the
  // offered distances count; anything else falls back to the default.
  const radiusParam = Number(searchParams.get("radius"));
  const radiusKm = (RADIUS_OPTIONS_KM as readonly number[]).includes(radiusParam) ? radiusParam : DEFAULT_RADIUS_KM;
  const minBedrooms = Number(searchParams.get("bedrooms")) || 0;
  const minGuests = Number(searchParams.get("guests")) || 0;
  // moveIn stays a plain "YYYY-MM-DD" string — exactly what
  // <input type="date"> submits and what availableFrom is stored as, so
  // comparing lexically avoids any Date/timezone parsing.
  const moveIn = searchParams.get("movein") || "";
  const activeAmenities = useMemo(
    () =>
      (searchParams.get("amenities") ?? "")
        .split(",")
        .filter((key): key is AmenityKey => AMENITY_KEYS.includes(key as AmenityKey)),
    [searchParams],
  );
  const priceMinRaw = searchParams.get("priceMin");
  const priceMaxRaw = searchParams.get("priceMax");
  const priceMin = priceMinRaw ? Number(priceMinRaw) : null;
  const priceMax = priceMaxRaw ? Number(priceMaxRaw) : null;
  const activeAvailableTo = useMemo(
    () =>
      (searchParams.get("availableTo") ?? "")
        .split(",")
        .filter((key): key is AvailableToFilterKey => AVAILABLE_TO_FILTER_KEYS.includes(key as AvailableToFilterKey)),
    [searchParams],
  );

  function applyFilters(updates: ListingFiltersUpdate) {
    const params = new URLSearchParams(searchParams.toString());
    const set = (key: string, value: string | null) => {
      if (value === null || value === "") params.delete(key);
      else params.set(key, value);
    };

    if (updates.bases !== undefined) set("base", updates.bases.length > 0 ? updates.bases.join(",") : null);
    if (updates.radiusKm !== undefined) set("radius", updates.radiusKm === DEFAULT_RADIUS_KM ? null : String(updates.radiusKm));
    if (updates.amenities !== undefined) set("amenities", updates.amenities.length > 0 ? updates.amenities.join(",") : null);
    if (updates.minBedrooms !== undefined) set("bedrooms", updates.minBedrooms > 0 ? String(updates.minBedrooms) : null);
    if (updates.minGuests !== undefined) set("guests", updates.minGuests > 0 ? String(updates.minGuests) : null);
    if (updates.moveIn !== undefined) set("movein", updates.moveIn || null);
    if (updates.priceMin !== undefined) set("priceMin", updates.priceMin != null ? String(updates.priceMin) : null);
    if (updates.priceMax !== undefined) set("priceMax", updates.priceMax != null ? String(updates.priceMax) : null);
    if (updates.availableTo !== undefined) set("availableTo", updates.availableTo.length > 0 ? updates.availableTo.join(",") : null);

    const query = params.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}#listings`, { scroll: false });
  }

  function clearAll() {
    // Keep which tab of the Homes page they're on (?for=sale or
    // ?for=temporary) — that's a tab, not a filter.
    const tab = searchParams.get("for");
    const keep = tab === "sale" || tab === "temporary" ? `?for=${tab}` : "";
    router.replace(`${pathname}${keep}#listings`, { scroll: false });
  }

  const activeCount =
    activeBases.length +
    (minBedrooms > 0 ? 1 : 0) +
    (minGuests > 0 ? 1 : 0) +
    (moveIn ? 1 : 0) +
    activeAmenities.length +
    (priceMin != null ? 1 : 0) +
    (priceMax != null ? 1 : 0) +
    activeAvailableTo.length;

  return {
    ALL_BASES,
    activeBases,
    radiusKm,
    minBedrooms,
    minGuests,
    moveIn,
    activeAmenities,
    priceMin,
    priceMax,
    activeAvailableTo,
    activeCount,
    applyFilters,
    clearAll,
  };
}
