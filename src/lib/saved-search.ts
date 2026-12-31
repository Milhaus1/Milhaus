// src/lib/saved-search.ts
// One search on Homes, Cars or Buy & Sell, as a plain object: what the
// filters on those pages hold and what an email alert (2026-12-29)
// remembers. The pages and the daily emails use the same matchesFilters,
// so an alert never disagrees with what the page shows.
//
// No server imports: the pages' browser components use this.

import { AMENITY_KEYS } from "@/lib/amenities";
import { BASE_NAMES, DEFAULT_RADIUS_KM, isNearBase, RADIUS_OPTIONS_KM } from "@/lib/bases";
import { bodyTypeOf, CAR_BODY_TYPE_KEYS, CAR_BODY_TYPE_LABELS, type CarBodyTypeKey } from "@/lib/car-body-types";
import { isPriceOnRequest } from "@/lib/home-price";
import { inUnit } from "@/lib/mileage";
import {
  CONDITION_KEYS,
  CONDITION_LABELS,
  PRODUCT_CATEGORY_KEYS,
  PRODUCT_CATEGORY_LABELS,
  type ConditionKey,
  type ProductCategoryKey,
} from "@/lib/product-categories";
import { matchesListing } from "@/lib/search-matching";
import type { Listing, ListingType } from "@/lib/types";

export const SEARCH_KINDS = ["rent", "sale", "temporary", "car", "product"] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];
export const AVAILABLE_TO_FILTER_KEYS = ["military_only", "military_and_expats"] as const;

export type SearchFilters = {
  q?: string;
  bases?: string[];
  /** km around each base. */
  km?: number;
  priceMin?: number;
  priceMax?: number;
  // Homes
  bedrooms?: number;
  guests?: number;
  moveIn?: string;
  amenities?: string[];
  availableTo?: string[];
  // Cars
  makes?: string[];
  /** Single years, only in alerts from before 2026-12-30 (now yearMin). */
  years?: string[];
  /** This year or newer. */
  yearMin?: number;
  /** In miles, as every car shows it. */
  mileageMax?: number;
  bodyTypes?: string[];
  transmissions?: string[];
  specs?: string[];
  // Buy & Sell
  categories?: string[];
  /** Cars too: "new" or "used". Not set: both. */
  conditions?: string[];
};

/** New or used, on the Cars page (the owner's side, 2026-12-30). */
export const CAR_CONDITIONS = ["new", "used"] as const;
export type CarCondition = (typeof CAR_CONDITIONS)[number];

export function isCarCondition(value: unknown): value is CarCondition {
  return (CAR_CONDITIONS as readonly unknown[]).includes(value);
}

export function isSearchKind(value: unknown): value is SearchKind {
  return (SEARCH_KINDS as readonly unknown[]).includes(value);
}

export function listingTypeOf(kind: SearchKind): ListingType {
  return kind === "car" || kind === "product" ? kind : "rental";
}

/** Only known fields with sensible values, always in the same order: what
 * a browser or an address sends can't be trusted. Empty ones are left out. */
export function cleanFilters(kind: SearchKind, input: unknown): SearchFilters {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const list = (key: string, allowed: readonly string[] | RegExp) => {
    const values = (Array.isArray(raw[key]) ? raw[key] : []).filter(
      (value): value is string => typeof value === "string" && (allowed instanceof RegExp ? allowed.test(value) : allowed.includes(value)),
    );
    return values.length > 0 ? [...new Set(values)].slice(0, 20).sort() : undefined;
  };
  const number = (key: string, max: number) => {
    const value = Number(raw[key]);
    return raw[key] != null && raw[key] !== "" && Number.isFinite(value) && value > 0 && value <= max ? value : undefined;
  };
  const home = listingTypeOf(kind) === "rental";
  const bases = list("bases", BASE_NAMES);
  const km = Number(raw.km);

  const filters: SearchFilters = {
    q: typeof raw.q === "string" ? raw.q.trim().replace(/\s+/g, " ").slice(0, 100) || undefined : undefined,
    bases,
    km: bases && (RADIUS_OPTIONS_KM as readonly number[]).includes(km) && km !== DEFAULT_RADIUS_KM ? km : undefined,
    priceMin: number("priceMin", 100_000_000),
    priceMax: number("priceMax", 100_000_000),
    ...(home && {
      bedrooms: number("bedrooms", 20),
      guests: kind === "temporary" ? number("guests", 50) : undefined,
      moveIn: typeof raw.moveIn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.moveIn) && !Number.isNaN(Date.parse(raw.moveIn)) ? raw.moveIn : undefined,
      amenities: list("amenities", AMENITY_KEYS),
      availableTo: kind === "sale" ? undefined : list("availableTo", AVAILABLE_TO_FILTER_KEYS),
    }),
    ...(kind === "car" && {
      // Makes are whatever sellers typed, so only their shape is checked.
      makes: list("makes", /^[\p{L}\p{N} .\-/&]{1,40}$/u),
      years: list("years", /^(19|20)\d{2}$/),
      yearMin: number("yearMin", 2100),
      mileageMax: number("mileageMax", 1_000_000),
      bodyTypes: list("bodyTypes", CAR_BODY_TYPE_KEYS),
      transmissions: list("transmissions", ["automatic", "manual"]),
      specs: list("specs", ["us", "eu"]),
      conditions: list("conditions", CAR_CONDITIONS),
    }),
    ...(kind === "product" && {
      categories: list("categories", PRODUCT_CATEGORY_KEYS),
      conditions: list("conditions", CONDITION_KEYS),
    }),
  };
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined));
}

/** ?search=… in an address, or null when there isn't a usable one. */
export function parseSearchParam(kind: SearchKind, value: string | undefined): SearchFilters | null {
  if (!value || value.length > 4000) return null;
  try {
    return cleanFilters(kind, JSON.parse(value));
  } catch {
    return null;
  }
}

/** Homes keeps its filters in the address one by one (?base=…&bedrooms=…),
 * as the homepage's search and old links do; searchPath writes them. */
export function homeFiltersFrom(kind: SearchKind, params: { get(name: string): string | null }): SearchFilters {
  const list = (name: string) => (params.get(name) ?? "").split(",").filter(Boolean);
  return cleanFilters(kind, {
    q: params.get("q") ?? undefined,
    bases: list("base"),
    km: params.get("radius") ?? undefined,
    bedrooms: params.get("bedrooms"),
    guests: params.get("guests"),
    moveIn: params.get("movein"),
    amenities: list("amenities"),
    availableTo: list("availableTo"),
    priceMin: params.get("priceMin"),
    priceMax: params.get("priceMax"),
  });
}

/** The filters on Homes, Cars and Buy & Sell, all of them. */
export function matchesFilters(listing: Listing, filters: SearchFilters): boolean {
  const { bases, amenities, availableTo, makes, years, bodyTypes, transmissions, specs, categories, conditions } = filters;
  const picked = (list: string[] | undefined): list is string[] => list !== undefined && list.length > 0;
  const oneOf = (list: string[] | undefined, value: string | null) => !picked(list) || (value !== null && list.includes(value));

  // Within 30 / 50 km of a picked base, or listed under it (2026-11-25).
  if (picked(bases) && !bases.some((base) => isNearBase(listing, base, filters.km ?? DEFAULT_RADIUS_KM))) return false;
  // A home at €1 is "price on request" and stays in, like one that doesn't
  // say its bedrooms: "from €1,000" used to hide most of them (2026-12-31).
  const priceUnknown = listing.type === "rental" && isPriceOnRequest(listing.priceEurMonth);
  if (filters.priceMin != null && !priceUnknown && listing.priceEurMonth < filters.priceMin) return false;
  if (filters.priceMax != null && listing.priceEurMonth > filters.priceMax) return false;
  // A home that doesn't say how many bedrooms or when it's free stays in
  // rather than being hidden by missing data.
  if (filters.bedrooms && listing.bedrooms != null && listing.bedrooms < filters.bedrooms) return false;
  if (filters.guests && listing.maxGuests != null && listing.maxGuests < filters.guests) return false;
  // "I need to move in by this date": free already, or by then.
  if (filters.moveIn && listing.availableFrom && listing.availableFrom > filters.moveIn) return false;
  // AND, not OR — "garage + garden" means both, as real estate filters
  // usually read.
  if (picked(amenities) && amenities.some((key) => !listing.amenities.includes(key))) return false;
  // OR within each group below: ticking two means "either one".
  if (!oneOf(availableTo, listing.availableTo)) return false;
  // Sellers write "Kia" and "KIA".
  if (picked(makes) && !makes.some((make) => make.toLowerCase() === listing.make?.toLowerCase())) return false;
  if (!oneOf(years, listing.year == null ? null : String(listing.year))) return false;
  if (filters.yearMin && (listing.year == null || listing.year < filters.yearMin)) return false;
  if (filters.mileageMax && (listing.mileageKm == null || inUnit(listing.mileageKm, "mi") > filters.mileageMax)) return false;
  if (picked(bodyTypes) && !oneOf(bodyTypes, bodyTypeOf(listing))) return false;
  if (!oneOf(transmissions, listing.transmission)) return false;
  if (!oneOf(specs, listing.usSpec === true ? "us" : listing.usSpec === false ? "eu" : null)) return false;
  if (!oneOf(categories, listing.productCategory)) return false;
  // A car whose seller didn't say counts as used: a new one always says so.
  if (!oneOf(conditions, listing.condition ?? (listing.type === "car" ? "used" : null))) return false;
  const q = filters.q?.trim().toLowerCase();
  return !q || matchesListing(listing, q);
}

export function matchesSearch(listing: Listing, kind: SearchKind, filters: SearchFilters): boolean {
  if (listing.type !== listingTypeOf(kind)) return false;
  if (listing.type === "rental" && listing.offerType !== kind) return false;
  return matchesFilters(listing, filters);
}

/** The page that shows this search, without the language prefix. */
export function searchPath(kind: SearchKind, filters: SearchFilters): string {
  const params = new URLSearchParams();
  if (kind === "car" || kind === "product") {
    if (Object.keys(filters).length > 0) params.set("search", JSON.stringify(filters));
  } else {
    // Read back by homeFiltersFrom.
    const values: Record<string, string | undefined> = {
      for: kind === "rent" ? undefined : kind,
      q: filters.q,
      base: filters.bases?.join(","),
      radius: filters.km?.toString(),
      bedrooms: filters.bedrooms?.toString(),
      guests: filters.guests?.toString(),
      movein: filters.moveIn,
      amenities: filters.amenities?.join(","),
      availableTo: filters.availableTo?.join(","),
      priceMin: filters.priceMin?.toString(),
      priceMax: filters.priceMax?.toString(),
    };
    for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  }
  const page = kind === "car" ? "/cars" : kind === "product" ? "/products" : "/listings";
  return `${page}${params.size > 0 ? `?${params}` : ""}`;
}

type Words = (key: string, values?: Record<string, string | number>) => string;

/** A search in words: "Cars · Ford or Jeep · SUV · up to $25,000 · near
 * Stuttgart". `t` is the SavedSearch texts, `tAmenity` the Amenities. */
export function describeSearch(kind: SearchKind, filters: SearchFilters, t: Words, tAmenity: Words): string {
  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: listingTypeOf(kind) === "rental" ? "EUR" : "USD",
    maximumFractionDigits: 0,
  });
  const either = (values: string[] | undefined, word: (value: string) => string = (value) => value) =>
    values?.map(word).join(` ${t("or")} `);
  const { priceMin, priceMax } = filters;

  return [
    t(`kind_${kind}`),
    filters.q && `“${filters.q}”`,
    either(filters.makes),
    either(filters.bodyTypes, (key) => CAR_BODY_TYPE_LABELS[key as CarBodyTypeKey]),
    either(filters.years),
    filters.yearMin && t("yearMin", { year: String(filters.yearMin) }),
    filters.mileageMax && t("mileageMax", { miles: filters.mileageMax.toLocaleString("en-US") }),
    either(filters.transmissions, (key) => t(key)),
    either(filters.specs, (key) => t(`spec_${key}`)),
    either(filters.categories, (key) => PRODUCT_CATEGORY_LABELS[key as ProductCategoryKey]),
    either(filters.conditions, (key) => (kind === "car" ? t(`condition_${key}`) : CONDITION_LABELS[key as ConditionKey])),
    filters.bedrooms && t("bedrooms", { count: filters.bedrooms }),
    filters.guests && t("guests", { count: filters.guests }),
    filters.moveIn && t("moveIn", { date: filters.moveIn }),
    filters.amenities?.map((key) => tAmenity(key)).join(", "),
    either(filters.availableTo, (key) => t(key)),
    priceMin && priceMax
      ? `${money.format(priceMin)}–${money.format(priceMax)}`
      : priceMax
        ? t("upTo", { price: money.format(priceMax) })
        : priceMin && t("from", { price: money.format(priceMin) }),
    filters.bases && t("near", { base: either(filters.bases)!, km: filters.km ?? DEFAULT_RADIUS_KM }),
  ]
    .filter(Boolean)
    .join(" · ");
}
