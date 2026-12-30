// src/components/cars-grid.tsx
// The Cars page below its header: car types as picture tiles, one bar of
// filters, and the cars.
//
// Rebuilt on 2026-12-30 (the owner's side: "more visual … filters easier
// to use"). Before, it was four drop-down buttons with an "Apply Filters"
// button. Now every choice works at once, shows as a chip that can be
// taken off again, and is kept in the address (?search=, the same as an
// email alert's link; ?sort=), so it's all still there when someone comes
// back from a car. The address is the only place filters live: there's no
// second copy to keep in step.
//
// Makes and types come from the cars that are listed, so no choice is a
// dead end; the numbers beside them count with the other filters as set.

"use client";

import { useTranslations } from "next-intl";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { CarListingCard } from "@/components/car-listing-card";
import { FilterCluster } from "@/components/filter-cluster";
import { RadiusChoice } from "@/components/radius-choice";
import { SaveAlertButton } from "@/components/save-alert-button";
import { BASE_NAMES, DEFAULT_RADIUS_KM, nearestKm } from "@/lib/bases";
import { bodyTypeOf, bodyTypePicture, CAR_BODY_TYPE_KEYS, CAR_BODY_TYPE_LABELS, type CarBodyTypeKey } from "@/lib/car-body-types";
import { firstPhotoIndices } from "@/lib/priority-indices";
import { CAR_CONDITIONS, cleanFilters, matchesFilters, parseSearchParam, type SearchFilters } from "@/lib/saved-search";
import { CAR_SORTS, isCarSort, sortCars } from "@/lib/sort-cars";
import type { Listing } from "@/lib/types";

const PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#B9C4D0,#5C6B7A)",
  "linear-gradient(135deg,#C7B8A0,#3E4A57)",
  "linear-gradient(135deg,#A9B4A0,#2C4053)",
  "linear-gradient(135deg,#D3C6A6,#4B5A6B)",
];

// Quick choices; any other price can be typed. Up to $100,000 and over
// (the owner's side, 2026-12-30): ending at $40,000 looked like a limit.
const PRICE_STEPS: { priceMin?: number; priceMax?: number }[] = [
  ...[10_000, 20_000, 30_000, 40_000, 60_000, 80_000, 100_000].map((priceMax) => ({ priceMax })),
  { priceMin: 100_000 },
];
const MILEAGE_STEPS = [15_000, 30_000, 50_000, 75_000, 100_000];

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("en-US");

const fieldClass = "h-12 w-full min-w-0 rounded-xl border bg-white px-3.5 text-base text-ink hover:border-ink/50 focus:border-ink focus:outline-2 focus:outline-ink";

/** What the address asks for. ?q= and ?base= come from the homepage's
 * search bar. */
function readFilters(params: { get(name: string): string | null }): SearchFilters {
  const search = params.get("search");
  if (search) return parseSearchParam("car", search) ?? {};
  return cleanFilters("car", { q: params.get("q") ?? undefined, bases: [params.get("base")] });
}

function writeParams(change: (params: URLSearchParams) => void) {
  const params = new URLSearchParams(window.location.search);
  change(params);
  window.history.replaceState(null, "", `${window.location.pathname}${params.size > 0 ? `?${params}` : ""}`);
}

/** Changes some filters; undefined or an empty list takes one off. */
function setFilters(change: SearchFilters | null) {
  writeParams((params) => {
    // From the address, not from the last render: two quick changes in a
    // row would lose the first.
    const next = change === null ? {} : cleanFilters("car", { ...readFilters(params), ...change });
    params.delete("q");
    params.delete("base");
    if (Object.keys(next).length > 0) params.set("search", JSON.stringify(next));
    else params.delete("search");
  });
}

function toggle(list: string[] | undefined, value: string): string[] {
  return list?.includes(value) ? list.filter((other) => other !== value) : [...(list ?? []), value];
}

/** A text field that keeps what's being typed to itself while it has the
 * focus: the address only holds the tidied value ("bmw", not "bmw "). */
function DraftInput({ value, onValue, ...props }: { value: string; onValue: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      {...props}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onBlur={() => setDraft(null)}
      onChange={(event) => {
        setDraft(event.target.value);
        onValue(event.target.value);
      }}
    />
  );
}

function CheckRow({ label, count, checked, onChange }: { label: string; count?: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-base text-ink hover:bg-canvas">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-5 w-5 flex-none accent-ink" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="text-ink-soft">{count}</span>}
    </label>
  );
}

export function CarsGrid({
  listings,
  favoriteIds,
  basePicker,
  sidebar,
}: {
  listings: Listing[];
  /** null = signed-out visitor (empty hearts that lead to sign-in); array (possibly
   * empty) = signed in, these listing IDs are favorited. */
  favoriteIds: string[] | null;
  /** "Near my base first", shown beside the sorting. */
  basePicker: React.ReactNode;
  /** The ad beside the cars. The type tiles run above both: beside it,
   * seven of them were too narrow for their names (2026-12-30). */
  sidebar: React.ReactNode;
}) {
  const t = useTranslations("CarsPage");
  const searchParams = useSearchParams();
  const [showAll, setShowAll] = useState(false);
  const favoriteIdSet = useMemo(() => new Set(favoriteIds ?? []), [favoriteIds]);
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const sortParam = searchParams.get("sort");
  const sort = isCarSort(sortParam) ? sortParam : null;

  // The page sends the cars in a new random order each time it's rendered
  // (mix-sellers.ts), and saving a favorite renders it again. Keep the
  // order the visitor first saw, so cards don't jump around under them.
  const [firstOrder] = useState(() => new Map(listings.map((listing, index) => [listing.id, index])));
  const ordered = useMemo(
    () => [...listings].sort((a, b) => (firstOrder.get(a.id) ?? listings.length) - (firstOrder.get(b.id) ?? listings.length)),
    [listings, firstOrder],
  );

  const sorted = useMemo(() => {
    const matching = ordered.filter((listing) => matchesFilters(listing, filters));
    // A picked order is followed to the letter: no favorites first.
    if (sort) return sortCars(matching, sort);
    // Favorites first, then, with a base picked, nearest first.
    const bases = filters.bases ?? [];
    return matching.sort(
      (a, b) =>
        Number(favoriteIdSet.has(b.id)) - Number(favoriteIdSet.has(a.id)) ||
        (bases.length > 0 ? nearestKm(a, bases) - nearestKm(b, bases) || 0 : 0),
    );
  }, [ordered, filters, favoriteIdSet, sort]);

  const options = useMemo(() => {
    const without = (key: keyof SearchFilters) => listings.filter((listing) => matchesFilters(listing, { ...filters, [key]: undefined }));
    const byCondition = without("conditions");
    const used = byCondition.filter((listing) => listing.condition !== "new").length;
    const byType = without("bodyTypes");
    const byMake = without("makes");
    // "Kia" and "KIA" are one make, in capitals only if everyone writes
    // it that way ("BMW").
    const makes = new Map<string, string>();
    for (const { make } of listings) {
      const known = make && makes.get(make.toLowerCase());
      if (make && (!known || (known === known.toUpperCase() && make !== make.toUpperCase()))) makes.set(make.toLowerCase(), make);
    }
    const years = [...new Set(listings.flatMap((listing) => (listing.year == null ? [] : [listing.year])))].sort((a, b) => b - a);
    return {
      conditions: { all: byCondition.length, new: byCondition.length - used, used },
      types: CAR_BODY_TYPE_KEYS.filter((type) => filters.bodyTypes?.includes(type) || listings.some((listing) => bodyTypeOf(listing) === type))
        .map((type) => ({ type, count: byType.filter((listing) => bodyTypeOf(listing) === type).length }))
        .sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type)),
      makes: [...makes.entries()]
        .map(([key, make]) => ({ make, count: byMake.filter((listing) => listing.make?.toLowerCase() === key).length }))
        .sort((a, b) => a.make.localeCompare(b.make)),
      years: filters.yearMin && !years.includes(filters.yearMin) ? [...years, filters.yearMin].sort((a, b) => b - a) : years,
    };
  }, [listings, filters]);

  const condition = filters.conditions?.length === 1 ? filters.conditions[0] : "all";
  const hasMake = (make: string) => filters.makes?.some((other) => other.toLowerCase() === make.toLowerCase()) ?? false;
  const priceText = filters.priceMin
    ? filters.priceMax
      ? `${dollars.format(filters.priceMin)} – ${dollars.format(filters.priceMax)}`
      : t("priceFrom", { price: dollars.format(filters.priceMin) })
    : filters.priceMax
      ? t("priceUpTo", { price: dollars.format(filters.priceMax) })
      : null;
  const specLabel = (spec: string) => t(spec === "us" ? "specOptUs" : "specOptEu");
  const transmissionLabel = (value: string) => t(value === "automatic" ? "transOptAutomatic" : "transOptManual");

  // Everything that's set in the bar, each one with a way to take it off.
  const chips: { label: string; off: SearchFilters }[] = [
    ...(filters.bodyTypes ?? []).map((type) => ({ label: CAR_BODY_TYPE_LABELS[type as CarBodyTypeKey], off: { bodyTypes: toggle(filters.bodyTypes, type) } })),
    ...(filters.bases ?? []).map((base) => ({
      label: t("chipBase", { base, km: filters.km ?? DEFAULT_RADIUS_KM }),
      off: { bases: toggle(filters.bases, base) },
    })),
    ...(filters.makes ?? []).map((make) => ({ label: make, off: { makes: toggle(filters.makes, make) } })),
    ...(priceText ? [{ label: priceText, off: { priceMin: undefined, priceMax: undefined } }] : []),
    ...(filters.yearMin ? [{ label: t("yearFrom", { year: String(filters.yearMin) }), off: { yearMin: undefined } }] : []),
    ...(filters.years ?? []).map((year) => ({ label: year, off: { years: toggle(filters.years, year) } })),
    ...(filters.mileageMax ? [{ label: t("mileageUpTo", { miles: number.format(filters.mileageMax) }), off: { mileageMax: undefined } }] : []),
    ...(filters.transmissions ?? []).map((value) => ({ label: transmissionLabel(value), off: { transmissions: toggle(filters.transmissions, value) } })),
    ...(filters.specs ?? []).map((spec) => ({ label: specLabel(spec), off: { specs: toggle(filters.specs, spec) } })),
    ...(filters.q ? [{ label: `“${filters.q}”`, off: { q: undefined } }] : []),
  ];

  // Whichever card actually renders a photo first is a real LCP
  // candidate on this page — see ListingCard's same-named prop.
  const priorityIndices = firstPhotoIndices(sorted, (listing) => listing.photos.length > 0, 3);

  const besideSidebar = (content: React.ReactNode) => (
    <div className="flex flex-col gap-8 lg:flex-row">
      <div className="min-w-0 flex-1">{content}</div>
      {sidebar}
    </div>
  );
  if (listings.length === 0) return besideSidebar(<p className="text-ink-soft">{t("emptyNone")}</p>);

  const select = (label: string, value: string, set: (value: string) => void, choices: [string, string][]) => (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => set(event.target.value)}
      className={`${fieldClass} pl-2.5 pr-2 last:col-span-2 2xl:last:col-span-1 ${value ? "border-ink font-semibold" : "border-canvas-deep"}`}
    >
      <option value="">{label}</option>
      {choices.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  );

  return (
    <>
      {/* ---------- TYPES ---------- */}
      <div
        role="group"
        aria-label={t("filterBodyType")}
        className="-mx-5 mb-5 flex gap-3 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-1 [&::-webkit-scrollbar]:hidden"
      >
        {options.types.map(({ type, count }) => {
          const on = filters.bodyTypes?.includes(type) ?? false;
          return (
            <button
              key={type}
              type="button"
              aria-pressed={on}
              onClick={() => setFilters({ bodyTypes: toggle(filters.bodyTypes, type) })}
              className={`group flex w-36 flex-none flex-col overflow-hidden rounded-2xl shadow-[0_2px_12px_rgba(16,24,66,0.12)] transition duration-200 [&:hover]:-translate-y-1 [&:hover]:shadow-[0_8px_22px_rgba(16,24,66,0.22)] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink lg:w-auto lg:min-w-[7.6rem] lg:max-w-60 lg:flex-1 ${
                on ? "bg-ink text-white ring-3 ring-ink" : "bg-white text-ink"
              } ${count === 0 && !on ? "opacity-50" : ""}`}
            >
              <span className="relative block aspect-[8/5] w-full flex-none overflow-hidden">
                <Image src={bodyTypePicture(type)} alt="" fill loading="eager" className="object-cover transition-transform duration-300 group-[&:hover]:scale-105" />
              </span>
              <span className="flex min-h-11 w-full flex-1 flex-wrap items-center justify-center gap-x-1.5 px-1.5 py-2 text-[0.95rem] font-semibold leading-tight">
                {on && <span aria-hidden="true">✓</span>}
                {CAR_BODY_TYPE_LABELS[type]}
                <span className={`font-normal ${on ? "text-white/80" : "text-ink-soft"}`}>{count}</span>
              </span>
            </button>
          );
        })}
      </div>

      {besideSidebar(
        <>
          {/* ---------- FILTERS ---------- */}
          <div className="mb-6 rounded-2xl bg-white p-3.5 shadow-[0_2px_12px_rgba(16,24,66,0.07)] sm:p-5">
            <div className="flex flex-col gap-3 md:flex-row">
              <div role="group" aria-label={t("conditionLabel")} className="flex flex-none rounded-xl bg-canvas-deep/50 p-1">
                {(["all", ...CAR_CONDITIONS] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={condition === option}
                    onClick={() => setFilters({ conditions: option === "all" ? undefined : [option] })}
                    className={`min-h-11 flex-auto whitespace-nowrap rounded-lg px-2.5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ink sm:px-5 ${
                      condition === option ? "bg-ink text-white" : "text-ink hover:bg-white"
                    }`}
                  >
                    {t(`condition_${option}`)}{" "}
                    <span className={`font-normal ${condition === option ? "text-white/80" : "text-ink-soft"}`}>{options.conditions[option]}</span>
                  </button>
                ))}
              </div>
              <DraftInput
                type="search"
                value={filters.q ?? ""}
                onValue={(q) => setFilters({ q })}
                placeholder={t("searchPlaceholder")}
                aria-label={t("searchPlaceholder")}
                className={`${fieldClass} border-canvas-deep md:h-[3.25rem] md:flex-1`}
              />
            </div>

            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-ink/40 font-semibold text-ink md:hidden"
            >
              {t(showAll ? "hideFilters" : "showFilters")}
              {chips.length > 0 && <span className="rounded-full bg-ink px-2 text-sm leading-6 text-white">{chips.length}</span>}
            </button>

            <div className={`mt-3 grid-cols-2 gap-2.5 md:grid md:grid-cols-4 2xl:grid-cols-7 ${showAll ? "grid" : "hidden"}`}>
              <FilterCluster field label={filters.bases?.join(", ") ?? t("filterBase")} badge={filters.bases?.length}>
                {/* A distance means nothing until there's a base to measure from. */}
                {filters.bases && <RadiusChoice value={filters.km ?? DEFAULT_RADIUS_KM} onChange={(km) => setFilters({ km })} />}
                <div className={filters.bases ? "mt-3" : ""}>
                  {BASE_NAMES.map((base) => (
                    <CheckRow key={base} label={base} checked={filters.bases?.includes(base) ?? false} onChange={() => setFilters({ bases: toggle(filters.bases, base) })} />
                  ))}
                </div>
              </FilterCluster>

              <FilterCluster field label={filters.makes?.join(", ") ?? t("filterMake")} badge={filters.makes?.length}>
                {options.makes.map(({ make, count }) => (
                  <CheckRow
                    key={make}
                    label={make}
                    count={count}
                    checked={hasMake(make)}
                    onChange={() =>
                      setFilters({ makes: hasMake(make) ? filters.makes?.filter((other) => other.toLowerCase() !== make.toLowerCase()) : [...(filters.makes ?? []), make] })
                    }
                  />
                ))}
              </FilterCluster>

              <FilterCluster field label={priceText ?? t("filterPrice")} badge={priceText ? 1 : undefined}>
                <div className="grid grid-cols-2 gap-2">
                  {PRICE_STEPS.map(({ priceMin, priceMax }) => {
                    const on = filters.priceMin === priceMin && filters.priceMax === priceMax;
                    return (
                      <button
                        key={`${priceMin}-${priceMax}`}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setFilters(on ? { priceMin: undefined, priceMax: undefined } : { priceMin, priceMax })}
                        className={`min-h-11 rounded-lg border px-1.5 text-[0.95rem] font-semibold ${on ? "border-ink bg-ink text-white" : "border-canvas-deep bg-white text-ink hover:border-ink"}`}
                      >
                        {priceMin ? t("priceFrom", { price: dollars.format(priceMin) }) : t("priceUpTo", { price: dollars.format(priceMax!) })}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 flex gap-2.5">
                  {(["priceMin", "priceMax"] as const).map((key) => (
                    <label key={key} className="min-w-0 flex-1 font-medium text-ink">
                      {t(key)}
                      <DraftInput
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={500}
                        value={filters[key]?.toString() ?? ""}
                        onValue={(value) => setFilters({ [key]: value === "" ? undefined : Number(value) })}
                        className={`${fieldClass} mt-1 border-canvas-deep`}
                      />
                    </label>
                  ))}
                </div>
              </FilterCluster>

              {select(t("filterYear"), filters.yearMin?.toString() ?? "", (value) => setFilters({ yearMin: value ? Number(value) : undefined }), options.years.map((year) => [String(year), t("yearFrom", { year: String(year) })]))}
              {select(t("filterMileage"), filters.mileageMax?.toString() ?? "", (value) => setFilters({ mileageMax: value ? Number(value) : undefined }), MILEAGE_STEPS.map((miles) => [String(miles), t("mileageUpTo", { miles: number.format(miles) })]))}
              {select(t("filterTransmission"), filters.transmissions?.length === 1 ? filters.transmissions[0] : "", (value) => setFilters({ transmissions: value ? [value] : undefined }), ["automatic", "manual"].map((value) => [value, transmissionLabel(value)]))}
              {select(t("filterUsSpec"), filters.specs?.length === 1 ? filters.specs[0] : "", (value) => setFilters({ specs: value ? [value] : undefined }), ["us", "eu"].map((value) => [value, specLabel(value)]))}
            </div>

            {chips.length > 0 && (
              <ul aria-label={t("chosenFilters")} className="mt-3.5 flex flex-wrap items-center gap-2">
                {chips.map(({ label, off }) => (
                  <li key={label}>
                    <button
                      type="button"
                      onClick={() => setFilters(off)}
                      aria-label={t("removeFilter", { filter: label })}
                      className="flex min-h-10 items-center gap-2 rounded-full bg-canvas-deep/60 px-4 text-[0.95rem] font-medium text-ink hover:bg-canvas-deep"
                    >
                      {label}
                      <span aria-hidden="true" className="text-lg leading-none">×</span>
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => setFilters(null)} className="min-h-10 px-2 font-semibold text-brass underline underline-offset-4">
                    {t("clearAll")}
                  </button>
                </li>
              </ul>
            )}
          </div>

          {/* key: another search is another alert. */}
          <SaveAlertButton key={JSON.stringify(filters)} kind="car" filters={filters} signedIn={favoriteIds !== null} />

          <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="font-display text-xl font-bold text-ink" role="status">
              {t("count", { count: sorted.length })}
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {basePicker}
              <label className="flex items-center gap-3 text-[0.95rem] font-medium text-ink">
                {t("sort")}
                <select
                  value={sort ?? ""}
                  onChange={(event) =>
                    writeParams((params) => {
                      if (event.target.value) params.set("sort", event.target.value);
                      else params.delete("sort");
                    })
                  }
                  className="h-11 min-w-0 rounded-full border border-canvas-deep bg-white px-4 pr-2 text-base font-semibold text-ink focus:border-ink focus:outline-2 focus:outline-ink"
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
          </div>

          {sorted.length === 0 ? (
            <div className="rounded-2xl bg-white px-6 py-10 text-center shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
              <p className="font-display text-xl font-bold text-ink">{t("emptyNoMatch")}</p>
              <p className="mt-1 text-ink-soft">{t("emptyHint")}</p>
              <button type="button" onClick={() => setFilters(null)} className="mt-5 min-h-12 rounded-full bg-ink px-7 font-semibold text-white hover:bg-ink-soft">
                {t("showAllCars")}
              </button>
            </div>
          ) : (
            // 3 columns, matching Homes exactly — Charlie's call, reversing
            // the earlier "Cars reads smaller, 4 columns" choice.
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
          )}
        </>,
      )}
    </>
  );
}

/** The most common ones first; any other after them. */
const TYPE_ORDER: CarBodyTypeKey[] = ["suv", "sedan", "wagon", "hatchback", "van", "truck", "coupe", "convertible", "sports_car"];
