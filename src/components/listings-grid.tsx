// src/components/listings-grid.tsx
// The Homes page below its heading: one bar with For rent | For sale |
// Temporary and the filters, then the homes.
//
// Rebuilt like the Cars page on 2026-12-31 (the owner's side). Before, it
// was four small drop-down buttons with pictograms and an "Apply Filters"
// button (the "Unified Category UX" spec). Now every choice works at once,
// shows as a chip that can be taken off, and is kept in the address, the
// only place filters live: coming back from a home shows the same list.
// The shared pieces are in src/components/filter-parts.tsx.
//
// Base (Terry's ask, 2026-11-25): a home counts as "near" a picked base
// when it's within 30 or 50 km of it (the visitor's choice, 50 by
// default), or when its lister picked that base — see isNearBase in
// src/lib/bases.ts. With a base picked, the nearest homes come first.
//
// Prices are per night on the Temporary tab (2026-11-25), which also asks
// how many guests. Switching tabs keeps base, bedrooms and features, not
// the price: a rent isn't a sale price.

"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { FilterCluster } from "@/components/filter-cluster";
import {
  CheckRow,
  DraftInput,
  type FilterChip,
  FilterChips,
  filterField,
  FilterSelect,
  MoreFiltersButton,
  PriceChoice,
  type PriceStep,
  SortSelect,
  toggle,
  writeParams,
} from "@/components/filter-parts";
import { ListingCard } from "@/components/listing-card";
import { RadiusChoice } from "@/components/radius-choice";
import { SaveAlertButton } from "@/components/save-alert-button";
import { Link } from "@/i18n/navigation";
import { AMENITY_KEYS, type AmenityKey } from "@/lib/amenities";
import { BASE_NAMES, DEFAULT_RADIUS_KM, nearestKm } from "@/lib/bases";
import { isPriceOnRequest } from "@/lib/home-price";
import { firstPhotoIndices } from "@/lib/priority-indices";
import { AVAILABLE_TO_FILTER_KEYS, cleanFilters, homeFiltersFrom, matchesFilters, searchPath, type SearchFilters } from "@/lib/saved-search";
import { HOME_SORTS, isHomeSort, sortHomes } from "@/lib/sort-homes";
import type { Listing, OfferType } from "@/lib/types";

const TABS = ["rent", "sale", "temporary"] as const;
const TAB_LABELS = { rent: "tabRent", sale: "tabSale", temporary: "tabTemporary" } as const;

// Quick choices; any other price can be typed.
const upTo = (...prices: number[]): PriceStep[] => [...prices.map((priceMax) => ({ priceMax })), { priceMin: prices[prices.length - 1] }];
const PRICE_STEPS: Record<OfferType, PriceStep[]> = {
  rent: upTo(1_000, 1_500, 2_000, 2_500, 3_000),
  sale: upTo(300_000, 400_000, 500_000, 700_000, 1_000_000),
  temporary: upTo(75, 100, 150, 200, 300),
};
const PRICE_ARROW: Record<OfferType, number> = { rent: 50, sale: 10_000, temporary: 5 };
const GUESTS = [2, 3, 4, 5, 6, 8];

const euros = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

const PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#D8C9A8,#A9AE83)",
  "linear-gradient(135deg,#C3B79D,#8C9873)",
  "linear-gradient(135deg,#CBBBA0,#8E7C63)",
  "linear-gradient(135deg,#D3C6A6,#9AA37E)",
  "linear-gradient(135deg,#C7B8A0,#7E8A6C)",
  "linear-gradient(135deg,#D9CBAF,#B0A184)",
];

// Shown to fill out the grid to 3 cards when real inventory is thin (a
// brand-new launch, or just a slow week) — but never disguised as actual
// listings. No price, no address, no photo of a specific house; a dashed
// border and centered text instead of the ListingCard treatment, same
// visual language as an "empty slot" UI convention. Never shown while a
// filter is active — padding a filtered, specific result set with generic
// filler would be actively misleading ("3 listings near Ramstein" when
// there's really 1), not just decorative.
const POST_PATHS: Record<OfferType, string> = { rent: "/post", sale: "/post?for=sale", temporary: "/post?for=temporary" };

function PlaceholderCard({ variant, offer }: { variant: 0 | 1 | 2; offer: OfferType }) {
  const t = useTranslations("ListingsGrid");
  const content: { heading: string; body: string; ctaLabel?: string; ctaHref?: string }[] = [
    { heading: t("placeholder1Heading"), body: t("placeholder1Body") },
    { heading: t("placeholder2Heading"), body: t("placeholder2Body"), ctaLabel: t("placeholder2Cta"), ctaHref: POST_PATHS[offer] },
    { heading: t("placeholder3Heading"), body: t("placeholder3Body"), ctaLabel: t("placeholder3Cta"), ctaHref: "/for-landlords" },
  ];
  const { heading, body, ctaLabel, ctaHref } = content[variant];

  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-ink/25 p-6 text-center">
      <p className="font-display text-base font-semibold text-ink">{heading}</p>
      <p className="text-sm text-ink-soft">{body}</p>
      {ctaHref && (
        <Link href={ctaHref} className="mt-2 text-sm font-semibold text-brass hover:underline">
          {ctaLabel} →
        </Link>
      )}
    </div>
  );
}

export function ListingsGrid({
  listings,
  counts,
  favoriteIds,
  basePicker,
  offer = "rent",
}: {
  /** Only this tab's homes. */
  listings: Listing[];
  /** How many homes each tab has. */
  counts: Record<OfferType, number>;
  /** null = signed-out visitor (empty hearts that lead to sign-in); array (possibly
   * empty) = signed in, these listing IDs are favorited. */
  favoriteIds: string[] | null;
  /** "Near my base first", shown beside the sorting. */
  basePicker: React.ReactNode;
  /** Which tab this is. Changes where "List your home" links go, hides
   * Available to and Pet friendly for sale, and adds Guests for temporary
   * living. */
  offer?: OfferType;
}) {
  const t = useTranslations("ListingsGrid");
  const tPage = useTranslations("ListingsPage");
  const tAmenities = useTranslations("Amenities");
  const tFilter = useTranslations("FilterModal");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const [showAll, setShowAll] = useState(false);
  const favoriteIdSet = useMemo(() => new Set(favoriteIds ?? []), [favoriteIds]);
  const filters = useMemo(() => homeFiltersFrom(offer, searchParams), [offer, searchParams]);
  const sortParam = searchParams.get("sort");
  const sort = isHomeSort(sortParam) ? sortParam : null;

  /** Changes some filters; undefined or an empty list takes one off, null
   * takes all of them off. */
  function setFilters(change: SearchFilters | null) {
    writeParams((params) => {
      // From the address, not from the last render: two quick changes in a
      // row would lose the first.
      const next = change === null ? {} : cleanFilters(offer, { ...homeFiltersFrom(offer, params), ...change });
      const order = params.get("sort");
      for (const key of [...params.keys()]) params.delete(key);
      for (const [key, value] of new URLSearchParams(searchPath(offer, next).split("?")[1] ?? "")) params.set(key, value);
      if (order) params.set("sort", order);
    });
  }

  const sorted = useMemo(() => {
    const matching = listings.filter((listing) => matchesFilters(listing, filters));
    // A picked order is followed to the letter: no favorites first.
    if (sort) return sortHomes(matching, sort);
    const bases = filters.bases ?? [];
    const byPrice = filters.priceMin != null || filters.priceMax != null;
    // Favorites first, then those with a price if that was asked for, then,
    // with a base picked, nearest first (homes with no map position last).
    return matching.sort(
      (a, b) =>
        Number(favoriteIdSet.has(b.id)) - Number(favoriteIdSet.has(a.id)) ||
        (byPrice ? Number(isPriceOnRequest(a.priceEurMonth)) - Number(isPriceOnRequest(b.priceEurMonth)) : 0) ||
        (bases.length > 0 ? nearestKm(a, bases) - nearestKm(b, bases) || 0 : 0),
    );
  }, [listings, filters, favoriteIdSet, sort]);

  // How many homes each feature would leave.
  const features = useMemo(
    () =>
      // Homes for sale never say Pet friendly — see ListingCard.
      AMENITY_KEYS.filter((key) => !(offer === "sale" && key === "pet_friendly")).map((key) => ({
        key,
        count: listings.filter((listing) => matchesFilters(listing, { ...filters, amenities: [...new Set([...(filters.amenities ?? []), key])] })).length,
      })),
    [listings, filters, offer],
  );

  const priceOf = ({ priceMin, priceMax }: PriceStep) =>
    priceMin
      ? priceMax
        ? `${euros.format(priceMin)} – ${euros.format(priceMax)}`
        : t("priceFrom", { price: euros.format(priceMin) })
      : priceMax
        ? t("priceUpTo", { price: euros.format(priceMax) })
        : null;
  const priceText = priceOf(filters);
  const moveInText = filters.moveIn
    ? t("moveInBy", { date: new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(filters.moveIn)) })
    : null;
  const availableLabel = (key: string) => tFilter(key === "military_only" ? "availableToMilitaryOnly" : "availableToMilitaryAndExpats");
  const amenityLabel = (key: string) => tAmenities(key as AmenityKey);

  const chips: FilterChip[] = [
    ...(filters.bases ?? []).map((base) => ({ label: t("chipBase", { base, km: filters.km ?? DEFAULT_RADIUS_KM }), off: { bases: toggle(filters.bases, base) } })),
    ...(priceText ? [{ label: priceText, off: { priceMin: undefined, priceMax: undefined } }] : []),
    ...(filters.bedrooms ? [{ label: t("bedroomsFrom", { count: filters.bedrooms }), off: { bedrooms: undefined } }] : []),
    ...(filters.guests ? [{ label: t("guestsFrom", { count: filters.guests }), off: { guests: undefined } }] : []),
    ...(moveInText ? [{ label: moveInText, off: { moveIn: undefined } }] : []),
    ...(filters.amenities ?? []).map((key) => ({ label: amenityLabel(key), off: { amenities: toggle(filters.amenities, key) } })),
    ...(filters.availableTo ?? []).map((key) => ({ label: availableLabel(key), off: { availableTo: toggle(filters.availableTo, key) } })),
    ...(filters.q ? [{ label: `“${filters.q}”`, off: { q: undefined } }] : []),
  ];

  // Only pad the *unfiltered* view — see PlaceholderCard's comment for why.
  const placeholderCount = chips.length > 0 ? 0 : Math.max(0, 3 - sorted.length);
  // Whichever card actually renders a photo first is a real LCP
  // candidate on this page — see ListingCard's same-named prop.
  const priorityIndices = firstPhotoIndices(sorted, (listing) => listing.photos.length > 0, 3);
  const kept: SearchFilters = { bases: filters.bases, km: filters.km, bedrooms: filters.bedrooms, amenities: filters.amenities };

  return (
    <>
      <div className="mb-6 rounded-2xl bg-white p-3.5 shadow-[0_2px_12px_rgba(16,24,66,0.07)] sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row">
          <nav aria-label={t("tabsLabel")} className="flex flex-none rounded-xl bg-canvas-deep/50 p-1">
            {TABS.map((tab) => (
              <Link
                key={tab}
                href={searchPath(tab, cleanFilters(tab, kept))}
                scroll={false}
                aria-current={offer === tab ? "page" : undefined}
                className={`flex min-h-11 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ink max-[380px]:gap-1 max-[380px]:px-1.5 max-[380px]:text-[0.92rem] max-[340px]:text-[0.8rem] sm:px-5 ${
                  offer === tab ? "bg-ink text-white" : "text-ink hover:bg-white"
                }`}
              >
                {tPage(TAB_LABELS[tab])}
                {/* No "0": an empty tab just shows its name (the owner's side, 2026-12-31). */}
                {counts[tab] > 0 && <span className={`font-normal ${offer === tab ? "text-white/80" : "text-ink-soft"}`}>{counts[tab]}</span>}
              </Link>
            ))}
          </nav>
          {listings.length > 0 && (
            <DraftInput
              type="search"
              value={filters.q ?? ""}
              onValue={(q) => setFilters({ q })}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              className={`${filterField} border-canvas-deep lg:h-[3.25rem] lg:flex-1`}
            />
          )}
        </div>

        {listings.length > 0 && (
          <>
            <MoreFiltersButton open={showAll} count={chips.length} label={t(showAll ? "hideFilters" : "showFilters")} onClick={() => setShowAll(!showAll)} />

            <div className={`mt-3 grid-cols-2 gap-2.5 md:grid md:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(9.75rem,1fr))] ${showAll ? "grid" : "hidden"}`}>
              <FilterCluster field label={filters.bases?.join(", ") ?? t("filterBase")} badge={filters.bases?.length}>
                {/* A distance means nothing until there's a base to measure from. */}
                {filters.bases && <RadiusChoice value={filters.km ?? DEFAULT_RADIUS_KM} onChange={(km) => setFilters({ km })} />}
                <div className={filters.bases ? "mt-3" : ""}>
                  {BASE_NAMES.map((base) => (
                    <CheckRow key={base} label={base} checked={filters.bases?.includes(base) ?? false} onChange={() => setFilters({ bases: toggle(filters.bases, base) })} />
                  ))}
                </div>
              </FilterCluster>

              <FilterCluster field label={priceText ?? t("filterPrice")} badge={priceText ? 1 : undefined}>
                <PriceChoice
                  filters={filters}
                  steps={PRICE_STEPS[offer]}
                  step={PRICE_ARROW[offer]}
                  words={{ of: (step) => priceOf(step)!, priceMin: t("priceMin"), priceMax: t("priceMax") }}
                  onChange={setFilters}
                />
                <p className="mt-3 text-sm text-ink-soft">{t("priceHint")}</p>
              </FilterCluster>

              <FilterSelect
                label={t("filterBedrooms")}
                value={filters.bedrooms?.toString() ?? ""}
                onValue={(value) => setFilters({ bedrooms: value ? Number(value) : undefined })}
                choices={[...new Set([1, 2, 3, 4, 5, ...(filters.bedrooms ? [filters.bedrooms] : [])])].map((count) => [String(count), t("bedroomsFrom", { count })])}
              />

              {offer === "temporary" && (
                <FilterSelect
                  label={t("filterGuests")}
                  value={filters.guests?.toString() ?? ""}
                  onValue={(value) => setFilters({ guests: value ? Number(value) : undefined })}
                  choices={[...new Set([...GUESTS, ...(filters.guests ? [filters.guests] : [])])].map((count) => [String(count), t("guestsFrom", { count })])}
                />
              )}

              <FilterCluster field label={moveInText ?? t("filterMoveIn")} badge={moveInText ? 1 : undefined}>
                <label className="font-medium text-ink">
                  {t("moveInLabel")}
                  <input
                    type="date"
                    value={filters.moveIn ?? ""}
                    onChange={(event) => setFilters({ moveIn: event.target.value || undefined })}
                    className={`${filterField} mt-1.5 border-canvas-deep`}
                  />
                </label>
                <p className="mt-2 text-sm text-ink-soft">{t("moveInHint")}</p>
              </FilterCluster>

              <FilterCluster field label={filters.amenities?.map(amenityLabel).join(", ") ?? t("filterFeatures")} badge={filters.amenities?.length}>
                {features.map(({ key, count }) => (
                  <CheckRow key={key} label={amenityLabel(key)} count={count} checked={filters.amenities?.includes(key) ?? false} onChange={() => setFilters({ amenities: toggle(filters.amenities, key) })} />
                ))}
              </FilterCluster>

              {/* Anyone can buy a home, so not for sale. */}
              {offer !== "sale" && (
                <FilterSelect
                  label={t("filterAvailableTo")}
                  value={filters.availableTo?.length === 1 ? filters.availableTo[0] : ""}
                  onValue={(value) => setFilters({ availableTo: value ? [value] : undefined })}
                  choices={AVAILABLE_TO_FILTER_KEYS.map((key) => [key, availableLabel(key)])}
                />
              )}
            </div>

            <FilterChips chips={chips} words={{ chosen: t("chosenFilters"), remove: (filter) => t("removeFilter", { filter }), clearAll: t("clearAll") }} onChange={setFilters} />
          </>
        )}
      </div>

      {/* key: another search is another alert. */}
      <SaveAlertButton key={JSON.stringify(filters)} kind={offer} filters={filters} signedIn={favoriteIds !== null} />

      {listings.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="font-display text-xl font-bold text-ink" role="status">
            {t("count", { count: sorted.length })}
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {basePicker}
            <SortSelect
              label={t("sort")}
              value={sort ?? ""}
              choices={[["", t("sort_none")], ...HOME_SORTS.map((option): [string, string] => [option, t(`sort_${option}`)])]}
              onValue={(value) =>
                writeParams((params) => {
                  if (value) params.set("sort", value);
                  else params.delete("sort");
                })
              }
            />
          </div>
        </div>
      )}

      {listings.length > 0 && sorted.length === 0 ? (
        <div className="rounded-2xl bg-white px-6 py-10 text-center shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
          <p className="font-display text-xl font-bold text-ink">{t("emptyNoMatch")}</p>
          <p className="mt-1 text-ink-soft">{t("emptyHint")}</p>
          <button type="button" onClick={() => setFilters(null)} className="mt-5 min-h-12 rounded-full bg-ink px-7 font-semibold text-white hover:bg-ink-soft">
            {t("showAllHomes")}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((listing, index) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              photoGradient={PHOTO_GRADIENTS[index % PHOTO_GRADIENTS.length]}
              isFavorited={favoriteIdSet.has(listing.id)}
              priority={priorityIndices.has(index)}
            />
          ))}
          {Array.from({ length: placeholderCount }).map((_, index) => (
            <PlaceholderCard key={`placeholder-${index}`} variant={index as 0 | 1 | 2} offer={offer} />
          ))}
        </div>
      )}
    </>
  );
}
