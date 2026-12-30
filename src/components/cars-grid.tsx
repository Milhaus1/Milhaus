// src/components/cars-grid.tsx
// The /cars browse grid — the Unified Category UX spec's top filter bar:
// Base 📍, Category Specifics 🏷 (make/year), Price 💰, Transmission /
// Spec ⭐ (renamed from the generic "Features/Badges" label the spec's
// other grids still use — Charlie's ask, this cluster is specifically
// transmission + US/EU spec, not tags) dropdown clusters, a keyword box,
// and an explicit Apply Filters button. Make and year options are derived from
// whatever's actually listed rather than a fixed list — unlike bases,
// "every car make/year that could ever be sold here" isn't a fixed,
// known set.
//
// Filter state is plain local state now, not URL params — the old
// per-click-writes-the-URL model doesn't fit an explicit Apply button
// (each toggle would've raced the next one against a stale
// searchParams snapshot). Resets on reload; that's an acceptable trade
// for a bar whose whole point is "nothing happens until you click
// Apply" anyway. initialQuery/initialBase are the one exception — seeded
// once from ?q=/?base= when the homepage's unified search bar sends a
// "Cars" pick straight here (see search/page.tsx's redirect) instead of
// to the generic /search page, so the visitor lands already filtered to
// what they searched for rather than on an empty grid.
//
// "New & used | New | Used" sits above the bar and works at once, without
// Apply (the owner's side, 2026-12-30): it's the first thing a buyer
// decides. Like sorting it's kept in the address (?condition=), so it's
// still set when someone comes back from a car.

"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CarListingCard } from "@/components/car-listing-card";
import { FilterBar } from "@/components/filter-bar";
import { FilterCheckboxList } from "@/components/filter-checkbox-list";
import { FilterCluster } from "@/components/filter-cluster";
import { RadiusChoice } from "@/components/radius-choice";
import { PriceRangeFields } from "@/components/price-range-fields";
import { SaveAlertButton } from "@/components/save-alert-button";
import { SearchNoResultsAlert } from "@/components/search-no-results-alert";
import { BASE_NAMES, DEFAULT_RADIUS_KM, nearestKm } from "@/lib/bases";
import { CAR_BODY_TYPE_KEYS, CAR_BODY_TYPE_LABELS } from "@/lib/car-body-types";
import { firstPhotoIndices } from "@/lib/priority-indices";
import { CAR_CONDITIONS, cleanFilters, isCarCondition, matchesFilters, type CarCondition, type SearchFilters } from "@/lib/saved-search";
import { CAR_SORTS, isCarSort, sortCars } from "@/lib/sort-cars";
import type { Listing } from "@/lib/types";

const PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#B9C4D0,#5C6B7A)",
  "linear-gradient(135deg,#C7B8A0,#3E4A57)",
  "linear-gradient(135deg,#A9B4A0,#2C4053)",
  "linear-gradient(135deg,#D3C6A6,#4B5A6B)",
];

type Applied = {
  base: string[];
  /** km around each picked base (2026-11-25) — see RadiusChoice. */
  radiusKm: number;
  make: string[];
  year: string[];
  bodyType: string[];
  transmission: string[];
  spec: string[];
  priceMin: number | null;
  priceMax: number | null;
};

const EMPTY_APPLIED: Applied = {
  base: [],
  radiusKm: DEFAULT_RADIUS_KM,
  make: [],
  year: [],
  bodyType: [],
  transmission: [],
  spec: [],
  priceMin: null,
  priceMax: null,
};

function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function CarsGrid({
  listings,
  initialQuery = "",
  initialBase = "",
  initialSearch,
  favoriteIds,
}: {
  listings: Listing[];
  initialQuery?: string;
  /** Carried over from the homepage's unified search bar (?base=) when a
   * visitor picks "Cars" and a location and hits Search there — see
   * search/page.tsx's redirect. */
  initialBase?: string;
  /** A saved search opened from an alert email or My Milhaus (?search=). */
  initialSearch?: SearchFilters | null;
  /** null = signed-out visitor (empty hearts that lead to sign-in); array (possibly
   * empty) = signed in, these listing IDs are favorited. */
  favoriteIds: string[] | null;
}) {
  const t = useTranslations("CarsPage");
  const tFilter = useTranslations("FilterModal");
  const [query, setQuery] = useState(initialSearch?.q ?? initialQuery);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const searchParams = useSearchParams();
  const [condition, setCondition] = useState<CarCondition | null>(() => {
    const param = searchParams.get("condition");
    if (isCarCondition(param)) return param;
    // "all" was picked over what a saved search says. That search may
    // also hold both, which is the same as neither.
    const saved = param === "all" ? undefined : initialSearch?.conditions;
    return saved?.length === 1 && isCarCondition(saved[0]) ? saved[0] : null;
  });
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
          make: initialSearch.makes ?? [],
          year: initialSearch.years ?? [],
          bodyType: initialSearch.bodyTypes ?? [],
          transmission: initialSearch.transmissions ?? [],
          spec: initialSearch.specs ?? [],
          priceMin: initialSearch.priceMin ?? null,
          priceMax: initialSearch.priceMax ?? null,
        }
      : initialBase
        ? { ...EMPTY_APPLIED, base: [initialBase] }
        : EMPTY_APPLIED,
  );
  const [applied, setApplied] = useState<Applied>(initialApplied);
  const [pending, setPending] = useState<Applied>(initialApplied);

  const makes = useMemo(
    () => Array.from(new Set(listings.map((l) => l.make).filter((m): m is string => !!m))).sort(),
    [listings],
  );
  const years = useMemo(
    () =>
      Array.from(new Set(listings.map((l) => l.year).filter((y): y is number => y != null)))
        .sort((a, b) => b - a)
        .map(String),
    [listings],
  );

  const activeCount =
    applied.base.length +
    applied.make.length +
    applied.year.length +
    applied.bodyType.length +
    applied.transmission.length +
    applied.spec.length +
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
    handleCondition(null);
  }

  function setParam(name: string, value: string | null) {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set(name, value);
    else params.delete(name);
    window.history.replaceState(null, "", `${window.location.pathname}${params.size > 0 ? `?${params}` : ""}`);
  }

  function handleCondition(value: CarCondition | null) {
    setCondition(value);
    setParam("condition", value ?? (initialSearch?.conditions ? "all" : null));
    setAlertDismissed(false);
  }

  // The page sends the cars in a new random order each time it's rendered
  // (mix-sellers.ts), and saving a favorite renders it again. Keep the
  // order the visitor first saw, so cards don't jump around under them.
  const [firstOrder] = useState(() => new Map(listings.map((listing, index) => [listing.id, index])));
  const ordered = useMemo(
    () => [...listings].sort((a, b) => (firstOrder.get(a.id) ?? listings.length) - (firstOrder.get(b.id) ?? listings.length)),
    [listings, firstOrder],
  );

  // The search as it's applied right now: filters the grid and is what
  // "Email me new matches" saves.
  const search = useMemo<SearchFilters>(
    () => ({
      q: query,
      bases: applied.base,
      km: applied.radiusKm,
      makes: applied.make,
      years: applied.year,
      bodyTypes: applied.bodyType,
      transmissions: applied.transmission,
      specs: applied.spec,
      priceMin: applied.priceMin ?? undefined,
      priceMax: applied.priceMax ?? undefined,
      conditions: condition ? [condition] : undefined,
    }),
    [query, applied, condition],
  );
  // How many cars each choice would show, with the other filters as set.
  const conditionCounts = useMemo(() => {
    const count = (conditions?: string[]) => listings.filter((listing) => matchesFilters(listing, { ...search, conditions })).length;
    return { all: count(), new: count(["new"]), used: count(["used"]) };
  }, [listings, search]);
  const filtered = useMemo(() => ordered.filter((listing) => matchesFilters(listing, search)), [ordered, search]);

  // Favorited listings first — stable sort, so everything else keeps
  // its existing relative order — then, with a base picked, nearest first.
  // Sorting (the owner's ask, 2026-12-29). Kept in the address (?sort=),
  // so it's still set when someone comes back from a car.
  const sortParam = searchParams.get("sort");
  const sort = isCarSort(sortParam) ? sortParam : null;

  const sorted = useMemo(
    () =>
      sort
        ? // A picked order is followed to the letter: no favorites first.
          sortCars(filtered, sort)
        : [...filtered].sort(
            (a, b) =>
              Number(favoriteIdSet.has(b.id)) - Number(favoriteIdSet.has(a.id)) ||
              (applied.base.length > 0 ? nearestKm(a, applied.base) - nearestKm(b, applied.base) || 0 : 0),
          ),
    [filtered, favoriteIdSet, applied.base, sort],
  );

  // Zero inventory (nothing posted yet) stays a plain line of text in
  // the grid area — not a search failure, so not the red alert. Zero
  // *matches* against real inventory is the alert case instead.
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

      <div
        role="group"
        aria-label={t("conditionLabel")}
        className="mb-4 flex w-full rounded-full border border-canvas-deep bg-white p-1 sm:inline-flex sm:w-auto"
      >
        {([null, ...CAR_CONDITIONS] as const).map((option) => {
          const key = option ?? "all";
          return (
            <button
              key={key}
              type="button"
              aria-pressed={condition === option}
              onClick={() => handleCondition(option)}
              className={`min-h-11 flex-auto whitespace-nowrap rounded-full px-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:px-6 ${
                condition === option ? "bg-ink text-white" : "text-ink hover:bg-canvas-deep/60"
              }`}
            >
              {t(`condition_${key}`)} <span className={`font-normal ${condition === option ? "text-white/80" : "text-ink-soft"}`}>{conditionCounts[key]}</span>
            </button>
          );
        })}
      </div>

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

        <FilterCluster
          label={tFilter("filterCategorySpecifics")}
          icon="🏷"
          badge={pending.make.length + pending.year.length + pending.bodyType.length || undefined}
        >
          <div className="flex flex-col gap-4">
            {/* Fixed vocab (unlike make/year below, which are derived
                from whatever's actually listed) — body type isn't
                something free text ever reliably contains ("2019 Toyota
                Camry SE" never says "sedan"), so it needs an explicit
                filter the same way it needs an explicit field on the
                listing itself; see car-body-types.ts and the migration
                that added it. */}
            <div>
              <span className="mb-1.5 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
                {t("filterBodyType")}
              </span>
              <FilterCheckboxList
                options={CAR_BODY_TYPE_KEYS.map((key) => ({ value: key, label: CAR_BODY_TYPE_LABELS[key] }))}
                selected={pending.bodyType}
                onToggle={(value) => setPending((p) => ({ ...p, bodyType: toggleIn(p.bodyType, value) }))}
              />
            </div>
            {makes.length > 0 && (
              <div>
                <span className="mb-1.5 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
                  {t("filterMake")}
                </span>
                <FilterCheckboxList
                  options={makes.map((m) => ({ value: m, label: m }))}
                  selected={pending.make}
                  onToggle={(value) => setPending((p) => ({ ...p, make: toggleIn(p.make, value) }))}
                />
              </div>
            )}
            {years.length > 0 && (
              <div>
                <span className="mb-1.5 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
                  {t("filterYear")}
                </span>
                <FilterCheckboxList
                  options={years.map((y) => ({ value: y, label: y }))}
                  selected={pending.year}
                  onToggle={(value) => setPending((p) => ({ ...p, year: toggleIn(p.year, value) }))}
                />
              </div>
            )}
          </div>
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

        {/* Own label, not the shared tFilter("filterFeatures") every
            other grid's ⭐ cluster uses (tags/badges) — this one is
            specifically Transmission + Spec, per Charlie's ask. */}
        <FilterCluster
          label={t("filterTransmissionSpec")}
          icon="⭐"
          badge={pending.transmission.length + pending.spec.length || undefined}
        >
          <div className="flex flex-col gap-4">
            <div>
              <span className="mb-1.5 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
                {t("filterTransmission")}
              </span>
              <FilterCheckboxList
                options={[
                  { value: "automatic", label: t("transOptAutomatic") },
                  { value: "manual", label: t("transOptManual") },
                ]}
                selected={pending.transmission}
                onToggle={(value) => setPending((p) => ({ ...p, transmission: toggleIn(p.transmission, value) }))}
              />
            </div>
            <div>
              <span className="mb-1.5 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
                {t("filterUsSpec")}
              </span>
              <FilterCheckboxList
                options={[
                  { value: "us", label: t("specOptUs") },
                  { value: "eu", label: t("specOptEu") },
                ]}
                selected={pending.spec}
                onToggle={(value) => setPending((p) => ({ ...p, spec: toggleIn(p.spec, value) }))}
              />
            </div>
          </div>
        </FilterCluster>
      </FilterBar>

      {/* key: another search is another alert. */}
      <SaveAlertButton
        key={JSON.stringify(cleanFilters("car", search))}
        kind="car"
        filters={cleanFilters("car", search)}
        signedIn={favoriteIds !== null}
      />

      {noInventory ? (
        <p className="text-ink-soft">{t("emptyNone")}</p>
      ) : (
        !noResults && (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <p className="text-ink-soft" role="status">
                {t("count", { count: sorted.length })}
              </p>
              <label className="flex items-center gap-3 font-medium text-ink">
                {t("sort")}
                <select
                  value={sort ?? ""}
                  onChange={(event) => setParam("sort", event.target.value)}
                  className="h-11 min-w-0 rounded-full border border-canvas-deep bg-white px-4 pr-2 text-base text-ink focus:border-ink focus:outline-2 focus:outline-ink"
                >
                  <option value="">{t("sort_none")}</option>
                  {CAR_SORTS.map((option) => (
                    <option key={option} value={option}>
                      {t(`sort_${option}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {/* 3 columns, matching Homes exactly — Charlie's call, reversing
                the earlier "Cars reads smaller, 4 columns" choice. */}
            <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {sorted.map((listing, index) => (
                <CarListingCard
                  key={listing.id}
                  listing={listing}
                  photoGradient={PHOTO_GRADIENTS[index % PHOTO_GRADIENTS.length]}
                  aspectClassName="aspect-[3/2]"
                  isFavorited={favoriteIdSet.has(listing.id)}
                  priority={priorityIndices.has(index)}
                />
              ))}
            </div>
          </>
        )
      )}
    </>
  );
}
