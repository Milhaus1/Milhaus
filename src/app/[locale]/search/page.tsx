// src/app/[locale]/search/page.tsx
// No longer a results page — Terry: a whole separate "Search results"
// page mixing every type together added a page nobody needed once each
// category could show its own matches on its own page with its own
// full filter bar (see /listings, /cars, /services, /events, each of
// which already accepts ?q=/?base= as its own starting filter — the
// earlier redirect-to-the-right-category work this builds on).
// This route never renders anything now, purely a server-side redirect:
//
// "product" goes to /products, the Buy & Sell page, which came back on
// 2026-12-12 and reads ?q=/?base= like the others. (While Buy & Sell was
// retired, 2026-10-26 to 2026-12-12, it had no entry here: /offers is
// Charlie's ad cards and ignores a search.)
//
// - A specific category (?category=rental/car/product/service) goes
//   straight to that category's own page, same as before.
// - "All categories" (or an unrecognized category) picks whichever
//   single page actually has the most matches for this query/location
//   and sends the visitor straight there instead of a generic results
//   page mixing types together. "Service" counts both the self-listed
//   "service" ListingType and the Military-Friendly Businesses
//   directory together, since both land on /services (same reasoning
//   as the specific-category redirect for "service" below).
// - Nothing matches anywhere — the one case with no page to send
//   someone to — redirects home instead, where a dismissible red alert
//   says so above the hero search bar (see page.tsx's own
//   `searchFailed` handling), rather than a results page just showing
//   "nothing found."

import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getActiveBusinesses } from "@/lib/businesses-queries";
import { getActiveEvents } from "@/lib/events-queries";
import { DEFAULT_RADIUS_KM, isNearBase } from "@/lib/bases";
import { getActiveListings } from "@/lib/listings";
import { matchesBusiness, matchesEvent, matchesListing } from "@/lib/search-matching";
import type { Listing, ListingType } from "@/lib/types";

type SearchParams = Promise<{ q?: string; category?: string; base?: string }>;

// rental_sale is the homepage's "Homes for Sale" option and
// rental_temporary its "Temporary living" (2026-11-25) — tabs of the
// Homes page, not listing types of their own.
type SearchCategory = ListingType | "rental_sale" | "rental_temporary";
const CATEGORY_REDIRECT_PATHS: Partial<Record<SearchCategory, string>> = {
  rental: "/listings",
  rental_sale: "/listings?for=sale",
  rental_temporary: "/listings?for=temporary",
  car: "/cars",
  product: "/products",
  service: "/services",
};

function buildQueryString(q?: string, base?: string): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (base) params.set("base", base);
  return params.toString();
}

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const { q, category, base } = await searchParams;
  const locale = await getLocale();
  const query = buildQueryString(q, base);

  const redirectPath = category ? CATEGORY_REDIRECT_PATHS[category as SearchCategory] : undefined;
  if (redirectPath) {
    redirect({ href: withQuery(redirectPath, query), locale });
  }

  const lowerQ = (q ?? "").trim().toLowerCase();

  const [rentals, cars, products, services, businesses, events] = await Promise.all([
    getActiveListings("rental"),
    getActiveListings("car"),
    getActiveListings("product"),
    getActiveListings("service"),
    getActiveBusinesses(),
    getActiveEvents(),
  ]);

  function countListings(listings: Listing[]): number {
    return listings.filter((listing) => {
      // Counted within the pages' default distance of the base
      // (2026-11-25), so this picks the page the visitor will actually
      // find results on.
      if (base && !isNearBase(listing, base, DEFAULT_RADIUS_KM)) return false;
      if (lowerQ && !matchesListing(listing, lowerQ)) return false;
      return true;
    }).length;
  }

  const businessCount = businesses.filter((business) => {
    if (base && !isNearBase(business, base, DEFAULT_RADIUS_KM)) return false;
    if (lowerQ && !matchesBusiness(business, lowerQ)) return false;
    return true;
  }).length;

  const eventCount = events.filter((event) => {
    if (base && !isNearBase(event, base, DEFAULT_RADIUS_KM)) return false;
    if (lowerQ && !matchesEvent(event, lowerQ)) return false;
    return true;
  }).length;

  const counts = [
    { path: "/listings", count: countListings(rentals.filter((home) => home.offerType === "rent")) },
    { path: "/listings?for=sale", count: countListings(rentals.filter((home) => home.offerType === "sale")) },
    { path: "/listings?for=temporary", count: countListings(rentals.filter((home) => home.offerType === "temporary")) },
    { path: "/cars", count: countListings(cars) },
    { path: "/products", count: countListings(products) },
    { path: "/services", count: countListings(services) + businessCount },
    { path: "/events", count: eventCount },
  ];

  const best = counts.reduce((max, entry) => (entry.count > max.count ? entry : max), counts[0]);

  if (best.count === 0) {
    const params = new URLSearchParams();
    if (q) params.set("searchFailed", q);
    redirect({ href: params.toString() ? `/?${params.toString()}` : "/", locale });
  }

  redirect({ href: withQuery(best.path, query), locale });
}

/** Appends the carried-over search to a path that may already have its
 * own query (/listings?for=sale). */
function withQuery(path: string, query: string): string {
  if (!query) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${query}`;
}
