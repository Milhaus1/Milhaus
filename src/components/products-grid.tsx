// src/components/products-grid.tsx
// The /products (Buy & Sell) browse grid. Deleted when Buy & Sell was
// retired for Special Offers (2026-10-26) and restored from git when it
// came back (Terry, 2026-12-12, at the boss's request), now with the
// 30 / 50 km base filter every other category got on 2026-11-25. It's the Unified Category UX spec's top filter
// bar: Base 📍, Category Specifics 🏷 (category), Price 💰, Features/
// Badges ⭐ (condition) dropdown clusters, a keyword box, and an explicit
// Apply Filters button. Plain local state, not URL params — see
// cars-grid.tsx's header comment for why (an explicit Apply button
// doesn't fit the old per-click-writes-the-URL model) and for why
// initialQuery/initialBase are the one exception, seeded from the
// homepage's unified search bar via search/page.tsx's redirect.

"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { FilterBar } from "@/components/filter-bar";
import { FilterCheckboxList } from "@/components/filter-checkbox-list";
import { FilterCluster } from "@/components/filter-cluster";
import { PriceRangeFields } from "@/components/price-range-fields";
import { RadiusChoice } from "@/components/radius-choice";
import { ProductListingCard } from "@/components/product-listing-card";
import { SaveAlertButton } from "@/components/save-alert-button";
import { SearchNoResultsAlert } from "@/components/search-no-results-alert";
import { BASE_NAMES, DEFAULT_RADIUS_KM, nearestKm } from "@/lib/bases";
import {
  CONDITION_KEYS,
  CONDITION_LABELS,
  PRODUCT_CATEGORY_KEYS,
  PRODUCT_CATEGORY_LABELS,
  type ConditionKey,
} from "@/lib/product-categories";
import { firstPhotoIndices } from "@/lib/priority-indices";
import { cleanFilters, matchesFilters, type SearchFilters } from "@/lib/saved-search";
import type { Listing } from "@/lib/types";

const PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#D8C9A8,#A9AE83)",
  "linear-gradient(135deg,#C3B79D,#8C9873)",
  "linear-gradient(135deg,#CBBBA0,#8E7C67)",
  "linear-gradient(135deg,#D3C6A6,#9AA37E)",
];

type Applied = {
  base: string[];
  /** km around each picked base (2026-11-25) — see RadiusChoice. */
  radiusKm: number;
  category: string[];
  condition: string[];
  priceMin: number | null;
  priceMax: number | null;
};

const EMPTY_APPLIED: Applied = { base: [], radiusKm: DEFAULT_RADIUS_KM, category: [], condition: [], priceMin: null, priceMax: null };

function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function ProductsGrid({
  listings,
  initialQuery = "",
  initialBase = "",
  initialSearch,
  favoriteIds,
}: {
  listings: Listing[];
  initialQuery?: string;
  /** Carried over from the homepage's unified search bar (?base=) — see
   * cars-grid.tsx's own prop comment. */
  initialBase?: string;
  /** A saved search opened from an alert email or My Milhaus (?search=). */
  initialSearch?: SearchFilters | null;
  /** null = signed-out visitor (empty hearts that lead to sign-in); array (possibly
   * empty) = signed in, these listing IDs are favorited. */
  favoriteIds: string[] | null;
}) {
  const t = useTranslations("ProductsPage");
  const tFilter = useTranslations("FilterModal");
  const [query, setQuery] = useState(initialSearch?.q ?? initialQuery);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const favoriteIdSet = useMemo(() => new Set(favoriteIds ?? []), [favoriteIds]);

  function handleQueryChange(value: string) {
    setQuery(value);
    setAlertDismissed(false);
  }

  const [initialApplied] = useState<Applied>(() =>
    initialSearch
      ? {
          base: initialSearch.bases ?? [],
          radiusKm: initialSearch.km ?? DEFAULT_RADIUS_KM,
          category: initialSearch.categories ?? [],
          condition: initialSearch.conditions ?? [],
          priceMin: initialSearch.priceMin ?? null,
          priceMax: initialSearch.priceMax ?? null,
        }
      : initialBase
        ? { ...EMPTY_APPLIED, base: [initialBase] }
        : EMPTY_APPLIED,
  );
  const [applied, setApplied] = useState<Applied>(initialApplied);
  const [pending, setPending] = useState<Applied>(initialApplied);

  const activeCount =
    applied.base.length +
    applied.category.length +
    applied.condition.length +
    (applied.priceMin != null ? 1 : 0) +
    (applied.priceMax != null ? 1 : 0);

  function handleApply() {
    setApplied(pending);
    setAlertDismissed(false);
  }

  function handleClearAll() {
    setPending(EMPTY_APPLIED);
    setApplied(EMPTY_APPLIED);
    setQuery("");
    setAlertDismissed(false);
  }

  // The search as it's applied right now: filters the grid and is what
  // "Email me new matches" saves.
  const search = useMemo<SearchFilters>(
    () => ({
      q: query,
      bases: applied.base,
      km: applied.radiusKm,
      categories: applied.category,
      conditions: applied.condition,
      priceMin: applied.priceMin ?? undefined,
      priceMax: applied.priceMax ?? undefined,
    }),
    [query, applied],
  );
  const filtered = useMemo(() => listings.filter((listing) => matchesFilters(listing, search)), [listings, search]);

  // Favorited listings first — stable sort, so everything else keeps
  // its existing relative order — then, with a base picked, nearest first.
  const sorted = useMemo(
    () =>
      [...filtered].sort(
        (a, b) =>
          Number(favoriteIdSet.has(b.id)) - Number(favoriteIdSet.has(a.id)) ||
          (applied.base.length > 0 ? nearestKm(a, applied.base) - nearestKm(b, applied.base) || 0 : 0),
      ),
    [filtered, favoriteIdSet, applied.base],
  );

  const noInventory = listings.length === 0;
  const noResults = !noInventory && sorted.length === 0;
  // Whichever card actually renders a photo first is a real LCP
  // candidate on this page — see ListingCard's same-named prop.
  const priorityIndices = firstPhotoIndices(sorted, (listing) => listing.photos.length > 0, 3);

  return (
    <>
      {noResults && !alertDismissed && (
        <SearchNoResultsAlert message={t("emptyNoMatch")} onDismiss={() => setAlertDismissed(true)} />
      )}

      <FilterBar
        keyword={query}
        onKeywordChange={handleQueryChange}
        keywordPlaceholder={t("searchPlaceholder")}
        activeCount={activeCount}
        activeLabel={(count) => tFilter("activeFiltersLabel", { count })}
        onApply={handleApply}
        applyLabel={tFilter("applyFilters")}
        onClear={handleClearAll}
        clearLabel={tFilter("clearAll")}
      >
        <FilterCluster label={t("filterBase")} icon="📍" badge={pending.base.length || undefined}>
          <div className="flex flex-col gap-3">
            <RadiusChoice value={pending.radiusKm} onChange={(km) => setPending((p) => ({ ...p, radiusKm: km }))} />
            <FilterCheckboxList
              options={BASE_NAMES.map((b) => ({ value: b, label: b }))}
              selected={pending.base}
              onToggle={(value) => setPending((p) => ({ ...p, base: toggleIn(p.base, value) }))}
            />
          </div>
        </FilterCluster>

        <FilterCluster label={tFilter("filterCategorySpecifics")} icon="🏷" badge={pending.category.length || undefined}>
          <FilterCheckboxList
            options={PRODUCT_CATEGORY_KEYS.map((key) => ({ value: key, label: PRODUCT_CATEGORY_LABELS[key] }))}
            selected={pending.category}
            onToggle={(value) => setPending((p) => ({ ...p, category: toggleIn(p.category, value) }))}
          />
        </FilterCluster>

        <FilterCluster
          label={tFilter("filterPrice")}
          icon="💰"
          badge={(pending.priceMin != null ? 1 : 0) + (pending.priceMax != null ? 1 : 0) || undefined}
        >
          <PriceRangeFields
            min={pending.priceMin}
            max={pending.priceMax}
            onMinChange={(value) => setPending((p) => ({ ...p, priceMin: value }))}
            onMaxChange={(value) => setPending((p) => ({ ...p, priceMax: value }))}
            minLabel={tFilter("priceMinUsd")}
            maxLabel={tFilter("priceMaxUsd")}
          />
        </FilterCluster>

        <FilterCluster label={tFilter("filterFeatures")} icon="⭐" badge={pending.condition.length || undefined}>
          <FilterCheckboxList
            options={CONDITION_KEYS.map((key) => ({ value: key, label: CONDITION_LABELS[key as ConditionKey] }))}
            selected={pending.condition}
            onToggle={(value) => setPending((p) => ({ ...p, condition: toggleIn(p.condition, value) }))}
          />
        </FilterCluster>
      </FilterBar>

      {/* key: another search is another alert. */}
      <SaveAlertButton
        key={JSON.stringify(cleanFilters("product", search))}
        kind="product"
        filters={cleanFilters("product", search)}
        signedIn={favoriteIds !== null}
      />

      {noInventory ? (
        <p className="text-ink-soft">{t("emptyNone")}</p>
      ) : (
        !noResults && (
          // 3 columns + 4:3, the same grid, card size and fonts as Homes
          // and Cars (Terry, 2026-12-12) — before its 2026-10-26
          // retirement it had 4 smaller square cards.
          <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((listing, index) => (
              <ProductListingCard
                key={listing.id}
                listing={listing}
                photoGradient={PHOTO_GRADIENTS[index % PHOTO_GRADIENTS.length]}
                aspectClassName="aspect-[3/2]"
                isFavorited={favoriteIdSet.has(listing.id)}
                priority={priorityIndices.has(index)}
              />
            ))}
          </div>
        )
      )}
    </>
  );
}
