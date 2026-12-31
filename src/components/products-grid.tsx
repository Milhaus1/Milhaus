// src/components/products-grid.tsx
// Buy & Sell below its header: categories as navy tiles, one bar of
// filters, and the items.
//
// Restored from git when Buy & Sell came back (2026-12-12), and rebuilt like
// Cars and Homes on 2026-12-31 (the owner's side: "look alike"). Before, it
// had drop-down buttons with emojis and an "Apply Filters" button. Every
// choice now works at once, shows as a chip and lives in the address
// (?search=, the same as an email alert's link; ?sort=).
//
// All six categories are always there, also empty ones: they show what can
// be sold here, and an empty one invites to be the first.

"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CategoryIcon, PRODUCT_COLORS } from "@/components/category-icons";
import { FilterCluster } from "@/components/filter-cluster";
import {
  CheckRow,
  DraftInput,
  type FilterChip,
  FilterChips,
  filterField,
  MoreFiltersButton,
  PriceChoice,
  type PriceStep,
  SortSelect,
  toggle,
  writeParams,
} from "@/components/filter-parts";
import { ProductListingCard } from "@/components/product-listing-card";
import { RadiusChoice } from "@/components/radius-choice";
import { SaveAlertButton } from "@/components/save-alert-button";
import { TypeTiles } from "@/components/type-tiles";
import { Link } from "@/i18n/navigation";
import { BASE_NAMES, DEFAULT_RADIUS_KM, nearestKm } from "@/lib/bases";
import { firstPhotoIndices } from "@/lib/priority-indices";
import { CONDITION_KEYS, CONDITION_LABELS, PRODUCT_CATEGORY_LABELS, type ConditionKey, type ProductCategoryKey } from "@/lib/product-categories";
import { cleanFilters, matchesFilters, parseSearchParam, type SearchFilters } from "@/lib/saved-search";
import { isProductSort, PRODUCT_SORTS, sortProducts } from "@/lib/sort-products";
import type { Listing } from "@/lib/types";

const PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#D8C9A8,#A9AE83)",
  "linear-gradient(135deg,#C3B79D,#8C9873)",
  "linear-gradient(135deg,#CBBBA0,#8E7C67)",
  "linear-gradient(135deg,#D3C6A6,#9AA37E)",
];

const TILE_ORDER: ProductCategoryKey[] = ["furniture", "electronics", "household", "baby_kids", "clothing", "other"];
const PRICE_STEPS: PriceStep[] = [...[25, 50, 100, 250, 500].map((priceMax) => ({ priceMax })), { priceMin: 500 }];

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** What the address asks for. ?q= and ?base= come from the homepage's
 * search bar. */
function readFilters(params: { get(name: string): string | null }): SearchFilters {
  const search = params.get("search");
  if (search) return parseSearchParam("product", search) ?? {};
  return cleanFilters("product", { q: params.get("q") ?? undefined, bases: [params.get("base")] });
}

/** Changes some filters; null takes all of them off. */
function setFilters(change: SearchFilters | null) {
  writeParams((params) => {
    // From the address, not from the last render: two quick changes in a
    // row would lose the first.
    const next = change === null ? {} : cleanFilters("product", { ...readFilters(params), ...change });
    params.delete("q");
    params.delete("base");
    if (Object.keys(next).length > 0) params.set("search", JSON.stringify(next));
    else params.delete("search");
  });
}

export function ProductsGrid({
  listings,
  favoriteIds,
  basePicker,
}: {
  listings: Listing[];
  /** null = signed-out visitor (empty hearts that lead to sign-in); array (possibly
   * empty) = signed in, these listing IDs are favorited. */
  favoriteIds: string[] | null;
  /** "Near my base first", shown beside the sorting. */
  basePicker: React.ReactNode;
}) {
  const t = useTranslations("ProductsPage");
  // The bar's own words are the same as on Homes.
  const tBar = useTranslations("ListingsGrid");
  const searchParams = useSearchParams();
  const [showAll, setShowAll] = useState(false);
  const favoriteIdSet = useMemo(() => new Set(favoriteIds ?? []), [favoriteIds]);
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const sortParam = searchParams.get("sort");
  const sort = isProductSort(sortParam) ? sortParam : null;

  const sorted = useMemo(() => {
    const matching = listings.filter((listing) => matchesFilters(listing, filters));
    if (sort) return sortProducts(matching, sort);
    // Favorites first, then, with a base picked, nearest first.
    const bases = filters.bases ?? [];
    return matching.sort(
      (a, b) =>
        Number(favoriteIdSet.has(b.id)) - Number(favoriteIdSet.has(a.id)) ||
        (bases.length > 0 ? nearestKm(a, bases) - nearestKm(b, bases) || 0 : 0),
    );
  }, [listings, filters, favoriteIdSet, sort]);

  // Each number counts with the other filters as they're set.
  const without = (key: keyof SearchFilters) => listings.filter((listing) => matchesFilters(listing, { ...filters, [key]: undefined }));
  const byCategory = without("categories");
  const byCondition = without("conditions");

  const priceOf = ({ priceMin, priceMax }: PriceStep) =>
    priceMin
      ? priceMax
        ? `${dollars.format(priceMin)} – ${dollars.format(priceMax)}`
        : tBar("priceFrom", { price: dollars.format(priceMin) })
      : priceMax
        ? tBar("priceUpTo", { price: dollars.format(priceMax) })
        : null;
  const priceText = priceOf(filters);

  const chips: FilterChip[] = [
    ...(filters.categories ?? []).map((key) => ({ label: PRODUCT_CATEGORY_LABELS[key as ProductCategoryKey], off: { categories: toggle(filters.categories, key) } })),
    ...(filters.bases ?? []).map((base) => ({ label: tBar("chipBase", { base, km: filters.km ?? DEFAULT_RADIUS_KM }), off: { bases: toggle(filters.bases, base) } })),
    ...(priceText ? [{ label: priceText, off: { priceMin: undefined, priceMax: undefined } }] : []),
    ...(filters.conditions ?? []).map((key) => ({ label: CONDITION_LABELS[key as ConditionKey], off: { conditions: toggle(filters.conditions, key) } })),
    ...(filters.q ? [{ label: `“${filters.q}”`, off: { q: undefined } }] : []),
  ];

  // Whichever card actually renders a photo first is a real LCP
  // candidate on this page — see ListingCard's same-named prop.
  const priorityIndices = firstPhotoIndices(sorted, (listing) => listing.photos.length > 0, 3);

  return (
    <>
      <TypeTiles
        label={t("filterCategory")}
        tiles={TILE_ORDER.map((key) => ({
          key,
          label: PRODUCT_CATEGORY_LABELS[key],
          color: PRODUCT_COLORS[key],
          count: byCategory.filter((listing) => listing.productCategory === key).length,
          on: filters.categories?.includes(key) ?? false,
          icon: (background) => <CategoryIcon category={key} cutout={background} className="h-11 w-11 flex-none" />,
        }))}
        onPick={(key) => setFilters({ categories: toggle(filters.categories, key) })}
      />

      <div className="mb-6 rounded-2xl bg-white p-3.5 shadow-[0_2px_12px_rgba(16,24,66,0.07)] sm:p-5">
        <div className="md:grid md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] md:gap-2.5">
          <DraftInput
            type="search"
            value={filters.q ?? ""}
            onValue={(q) => setFilters({ q })}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className={`${filterField} border-canvas-deep`}
          />
          <MoreFiltersButton open={showAll} count={chips.length} label={tBar(showAll ? "hideFilters" : "showFilters")} onClick={() => setShowAll(!showAll)} />
          <div className={`mt-3 grid-cols-2 gap-2.5 md:contents ${showAll ? "grid" : "hidden"}`}>
            <FilterCluster field label={filters.bases?.join(", ") ?? t("filterBase")} badge={filters.bases?.length}>
              {/* A distance means nothing until there's a base to measure from. */}
              {filters.bases && <RadiusChoice value={filters.km ?? DEFAULT_RADIUS_KM} onChange={(km) => setFilters({ km })} />}
              <div className={filters.bases ? "mt-3" : ""}>
                {BASE_NAMES.map((base) => (
                  <CheckRow key={base} label={base} checked={filters.bases?.includes(base) ?? false} onChange={() => setFilters({ bases: toggle(filters.bases, base) })} />
                ))}
              </div>
            </FilterCluster>
            <FilterCluster field label={priceText ?? tBar("filterPrice")} badge={priceText ? 1 : undefined}>
              <PriceChoice
                filters={filters}
                steps={PRICE_STEPS}
                step={10}
                words={{ of: (step) => priceOf(step)!, priceMin: t("priceMin"), priceMax: t("priceMax") }}
                onChange={setFilters}
              />
            </FilterCluster>
            <FilterCluster
              field
              label={filters.conditions?.map((key) => CONDITION_LABELS[key as ConditionKey]).join(", ") ?? t("filterCondition")}
              badge={filters.conditions?.length}
            >
              {CONDITION_KEYS.map((key) => (
                <CheckRow
                  key={key}
                  label={CONDITION_LABELS[key]}
                  count={byCondition.filter((listing) => listing.condition === key).length || undefined}
                  checked={filters.conditions?.includes(key) ?? false}
                  onChange={() => setFilters({ conditions: toggle(filters.conditions, key) })}
                />
              ))}
            </FilterCluster>
          </div>
        </div>
        <FilterChips chips={chips} words={{ chosen: tBar("chosenFilters"), remove: (filter) => tBar("removeFilter", { filter }), clearAll: tBar("clearAll") }} onChange={setFilters} />
      </div>

      {/* key: another search is another alert. */}
      <SaveAlertButton key={JSON.stringify(filters)} kind="product" filters={filters} signedIn={favoriteIds !== null} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="font-display text-xl font-bold text-ink" role="status">
          {sorted.length > 0 && t("count", { count: sorted.length })}
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {basePicker}
          <SortSelect
            label={tBar("sort")}
            value={sort ?? ""}
            choices={[["", tBar("sort_none")], ...PRODUCT_SORTS.map((option): [string, string] => [option, tBar(`sort_${option}`)])]}
            onValue={(value) =>
              writeParams((params) => {
                if (value) params.set("sort", value);
                else params.delete("sort");
              })
            }
          />
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl bg-white px-6 py-10 text-center shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
          <p className="font-display text-xl font-bold text-ink">{t(listings.length === 0 ? "emptyNone" : "emptyNoMatch")}</p>
          {listings.length > 0 && <p className="mt-1 text-ink-soft">{t("emptyHint")}</p>}
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/post-product" className="inline-flex min-h-12 items-center rounded-full bg-brass px-7 font-semibold text-white hover:bg-brass-deep">
              {t("sellSomething")}
            </Link>
            {chips.length > 0 && listings.length > 0 && (
              <button type="button" onClick={() => setFilters(null)} className="min-h-12 rounded-full bg-ink px-7 font-semibold text-white hover:bg-ink-soft">
                {t("showAll")}
              </button>
            )}
          </div>
        </div>
      ) : (
        // The same grid, card size and fonts as Homes and Cars (Terry,
        // 2026-12-12).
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
      )}
    </>
  );
}
