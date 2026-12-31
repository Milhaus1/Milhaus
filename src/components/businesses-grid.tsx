// src/components/businesses-grid.tsx
// The Services page below its header: kinds of business as navy tiles, one
// bar of filters, and the businesses.
//
// Rebuilt like Cars and Homes on 2026-12-31 (the owner's side: "look
// alike"); before, it had drop-down buttons with emojis and an "Apply
// Filters" button. Every choice works at once, shows as a chip and lives in
// the address (?type=, ?base=, ?radius=, ?q=, ?tags=, ?rating=). No price:
// businesses have none.
//
// Only kinds that have a business get a tile, and the rating and "English
// friendly …" filters appear once a business has one: at the time none did,
// so both only ever led to an empty page.

"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { BusinessCard } from "@/components/business-card";
import { BUSINESS_COLORS, CategoryIcon } from "@/components/category-icons";
import { FilterCluster } from "@/components/filter-cluster";
import { CheckRow, DraftInput, FilterChips, filterField, FilterSelect, MoreFiltersButton, toggle, writeParams } from "@/components/filter-parts";
import { RadiusChoice } from "@/components/radius-choice";
import { TypeTiles } from "@/components/type-tiles";
import { BASE_NAMES, DEFAULT_RADIUS_KM, isNearBase, nearestKm, RADIUS_OPTIONS_KM } from "@/lib/bases";
import { BUSINESS_CATEGORY_KEYS, BUSINESS_CATEGORY_LABELS, BUSINESS_TAG_KEYS, BUSINESS_TAG_LABELS, type Business } from "@/lib/businesses";
import { firstPhotoIndices } from "@/lib/priority-indices";
import { matchesBusiness } from "@/lib/search-matching";

const TILE_ORDER = Object.keys(BUSINESS_COLORS) as (keyof typeof BUSINESS_COLORS)[];
const RATINGS = [3, 4, 4.5];

type Filters = { q: string; types: string[]; bases: string[]; km: number; tags: string[]; rating: number };
type Change = Partial<Record<"q" | "type" | "base" | "radius" | "tags" | "rating", string | string[] | null>>;

/** Only what we know: an address can say anything. */
function readFilters(params: { get(name: string): string | null }): Filters {
  const list = (name: string, allowed: readonly string[]) => (params.get(name) ?? "").split(",").filter((value) => allowed.includes(value));
  const km = Number(params.get("radius"));
  const rating = Number(params.get("rating"));
  return {
    q: (params.get("q") ?? "").trim().slice(0, 100),
    types: list("type", BUSINESS_CATEGORY_KEYS),
    bases: list("base", BASE_NAMES),
    km: (RADIUS_OPTIONS_KM as readonly number[]).includes(km) ? km : DEFAULT_RADIUS_KM,
    tags: list("tags", BUSINESS_TAG_KEYS),
    rating: RATINGS.includes(rating) ? rating : 0,
  };
}

function setFilters(change: Change) {
  writeParams((params) => {
    for (const [key, value] of Object.entries(change)) {
      const text = Array.isArray(value) ? value.join(",") : value;
      if (text) params.set(key, text);
      else params.delete(key);
    }
  });
}

const NONE: Change = { q: null, type: null, base: null, radius: null, tags: null, rating: null };

function matches(business: Business, { q, types, bases, km, tags, rating }: Filters): boolean {
  // Within 30 / 50 km of a picked base, or listed under it (2026-11-25).
  if (bases.length > 0 && !bases.some((base) => isNearBase(business, base, km))) return false;
  if (types.length > 0 && !types.includes(business.category)) return false;
  if (rating > 0 && (business.rating ?? 0) < rating) return false;
  if (tags.some((tag) => !(business.tags as string[]).includes(tag))) return false;
  return !q || matchesBusiness(business, q.toLowerCase());
}

export function BusinessesGrid({ businesses }: { businesses: Business[] }) {
  const t = useTranslations("ServicesPage");
  // The bar's own words are the same as on Homes.
  const tBar = useTranslations("ListingsGrid");
  const searchParams = useSearchParams();
  const [showAll, setShowAll] = useState(false);
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const { q, types, bases, km, tags, rating } = filters;

  const shown = useMemo(() => {
    const matching = businesses.filter((business) => matches(business, filters));
    // With a base picked, nearest first (stable, so ties keep their order).
    return filters.bases.length > 0 ? matching.sort((a, b) => nearestKm(a, filters.bases) - nearestKm(b, filters.bases) || 0) : matching;
  }, [businesses, filters]);

  if (businesses.length === 0) return <p className="text-ink-soft">{t("emptyNone")}</p>;

  // Each number counts with the other filters as they're set.
  const byType = businesses.filter((business) => matches(business, { ...filters, types: [] }));
  const hasTags = tags.length > 0 || businesses.some((business) => business.tags.length > 0);
  const hasRatings = rating > 0 || businesses.some((business) => business.rating !== null);

  const chips: { label: string; off: Change }[] = [
    ...types.map((type) => ({ label: BUSINESS_CATEGORY_LABELS[type as keyof typeof BUSINESS_CATEGORY_LABELS], off: { type: toggle(types, type) } })),
    ...bases.map((base) => ({ label: tBar("chipBase", { base, km }), off: { base: toggle(bases, base) } })),
    ...tags.map((tag) => ({ label: BUSINESS_TAG_LABELS[tag as keyof typeof BUSINESS_TAG_LABELS], off: { tags: toggle(tags, tag) } })),
    ...(rating > 0 ? [{ label: `★ ${rating}+`, off: { rating: null } }] : []),
    ...(q ? [{ label: `“${q}”`, off: { q: null } }] : []),
  ];

  // Whichever card actually renders a photo first is a real LCP
  // candidate on this page — see ListingCard's same-named prop.
  const priorityIndices = firstPhotoIndices(shown, (business) => Boolean(business.coverImageUrl), 3);

  return (
    <>
      <TypeTiles
        label={t("filterCategory")}
        tiles={TILE_ORDER.filter((key) => types.includes(key) || businesses.some((business) => business.category === key)).map((key) => ({
          key,
          label: BUSINESS_CATEGORY_LABELS[key],
          color: BUSINESS_COLORS[key],
          count: byType.filter((business) => business.category === key).length,
          on: types.includes(key),
          icon: (background) => <CategoryIcon category={key} cutout={background} className="h-11 w-11 flex-none" />,
        }))}
        onPick={(key) => setFilters({ type: toggle(types, key) })}
      />

      <div className="mb-6 rounded-2xl bg-white p-3.5 shadow-[0_2px_12px_rgba(16,24,66,0.07)] sm:p-5">
        <div className="md:flex md:gap-2.5">
          <div className="md:min-w-0 md:flex-[1.6]">
            <DraftInput
              type="search"
              value={q}
              onValue={(value) => setFilters({ q: value.trim() })}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              className={`${filterField} border-canvas-deep`}
            />
          </div>
          {/* With only one other filter there's nothing to fold away. */}
          {(hasTags || hasRatings) && (
            <MoreFiltersButton open={showAll} count={chips.length} label={tBar(showAll ? "hideFilters" : "showFilters")} onClick={() => setShowAll(!showAll)} />
          )}
          <div className={`mt-3 gap-2.5 md:mt-0 md:flex md:min-w-0 md:flex-[1.4] md:[&>*]:flex-1 ${showAll || !(hasTags || hasRatings) ? "grid" : "hidden"}`}>
            <FilterCluster field label={bases.join(", ") || t("filterBase")} badge={bases.length || undefined}>
              {/* A distance means nothing until there's a base to measure from. */}
              {bases.length > 0 && <RadiusChoice value={km} onChange={(value) => setFilters({ radius: value === DEFAULT_RADIUS_KM ? null : String(value) })} />}
              <div className={bases.length > 0 ? "mt-3" : ""}>
                {BASE_NAMES.map((base) => (
                  <CheckRow key={base} label={base} checked={bases.includes(base)} onChange={() => setFilters({ base: toggle(bases, base) })} />
                ))}
              </div>
            </FilterCluster>
            {hasTags && (
              <FilterCluster field label={tBar("filterFeatures")} badge={tags.length || undefined}>
                {BUSINESS_TAG_KEYS.map((tag) => (
                  <CheckRow key={tag} label={BUSINESS_TAG_LABELS[tag]} checked={tags.includes(tag)} onChange={() => setFilters({ tags: toggle(tags, tag) })} />
                ))}
              </FilterCluster>
            )}
            {hasRatings && (
              <FilterSelect label={t("filterAnyRating")} value={rating ? String(rating) : ""} onValue={(value) => setFilters({ rating: value || null })} choices={RATINGS.map((value) => [String(value), `★ ${value}+`])} />
            )}
          </div>
        </div>
        <FilterChips
          chips={chips}
          words={{ chosen: tBar("chosenFilters"), remove: (filter) => tBar("removeFilter", { filter }), clearAll: tBar("clearAll") }}
          onChange={(change) => setFilters(change ?? NONE)}
        />
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl bg-white px-6 py-10 text-center shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
          <p className="font-display text-xl font-bold text-ink">{t("emptyNoMatch")}</p>
          <button type="button" onClick={() => setFilters(NONE)} className="mt-5 min-h-12 rounded-full bg-ink px-7 font-semibold text-white hover:bg-ink-soft">
            {t("showAll")}
          </button>
        </div>
      ) : (
        <>
          <p className="mb-5 font-display text-xl font-bold text-ink" role="status">
            {t("count", { count: shown.length })}
          </p>
          <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((business, index) => (
              <BusinessCard key={business.id} business={business} priority={priorityIndices.has(index)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
