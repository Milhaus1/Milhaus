// src/app/[locale]/my-listings/page.tsx
// A poster's own dashboard — every listing they've posted (rental or
// car), any status, with one-click status actions, plus the public
// profile editor that shows up on SellerCard everywhere their listings
// appear. This is the "BMW dealer with 20 cars" answer: one account, one
// place to keep up with everything posted under it, same idea as
// bookoo's "My Items" — styled like the rest of Milhaus, not like bookoo.
//
// Content editing lives at /edit-listing/[id] (the Edit button on each
// row); the status buttons here stay one-click.
//
// "Your businesses" (2026-11-17): businesses listed from this account,
// each with an Edit button to /edit-business/[id]. Until then a business
// couldn't be changed at all after it was submitted — Charlie found that
// with The Used Car Guys Stuttgart.
//
// "Your traffic" (2026-12-28): views and contact clicks on the seller's
// live ads and businesses, see traffic-section.tsx.

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { archiveMyListing, markMyListingRented, renewMyListing, resubmitMyListing } from "./actions";
import { ProfileEditor } from "@/components/profile-editor";
import { TrafficSection } from "@/components/traffic-section";
import { Link } from "@/i18n/navigation";
import { getMyListings } from "@/lib/listings";
import { getProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";
import { getSellerTraffic, trafficPeriod } from "@/lib/traffic";
import type { Listing, ListingStatus } from "@/lib/types";

export const metadata: Metadata = {
  title: "My listings",
  robots: { index: false, follow: false },
};

// Homes and services price in EUR, cars and items for sale price in
// USD (Terry's split) — this dashboard lists all four types together,
// so the formatter has to be picked per row instead of once up top.
const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const eurFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

function formatListingPrice(listing: Listing): string {
  const formatter = listing.type === "car" || listing.type === "product" ? usdFormatter : eurFormatter;
  return formatter.format(listing.priceEurMonth);
}

function listingLabel(listing: Listing): string {
  return listing.type === "car" ? `${listing.year} ${listing.make} ${listing.model}` : listing.title;
}

const LISTING_PATH: Record<Listing["type"], string> = {
  rental: "/listings",
  car: "/cars",
  product: "/products",
  service: "/services",
};

function listingHref(listing: Listing): string {
  return `${LISTING_PATH[listing.type]}/${listing.id}`;
}

// Matches the 3-day warning email (src/app/api/cron/expire-listings) —
// the Renew button shows up on a live listing from the moment that email
// could have gone out, so its link always lands on a button.
const RENEW_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

type SearchParams = Promise<{ traffic?: string }>;

export default async function MyListingsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("MyListings");
  const locale = await getLocale();
  const expiryFormatter = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" });
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const now = Date.now();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/my-listings");

  const [listings, profile, { count: adSpotCount }, { data: businesses }, traffic] = await Promise.all([
    getMyListings(user.id),
    getProfile(user.id),
    // Only advertisers get the My ads button — most posters never buy one.
    supabase.from("ad_slots").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
    // "businesses: owners read their own" RLS lets this see hidden ones too.
    supabase
      .from("businesses")
      .select("id, name, city, status, is_active, consent_status")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    getSellerTraffic(user.id, trafficPeriod((await searchParams).traffic)),
  ]);

  const liveAds = [
    ...listings
      .filter((listing) => listing.status === "active")
      .map((listing) => ({
        id: listing.id,
        href: listingHref(listing),
        name: listingLabel(listing),
        detail: `${formatListingPrice(listing)} · ${listing.city}`,
      })),
    ...(businesses ?? [])
      .filter((business) => business.status === "active" && business.is_active)
      .map((business) => ({ id: business.id, href: `/businesses/${business.id}`, name: business.name, detail: business.city })),
  ];

  const groups: { status: ListingStatus; heading: string; empty: string }[] = [
    { status: "pending_review", heading: t("pendingHeading"), empty: t("pendingEmpty") },
    { status: "active", heading: t("activeHeading"), empty: t("activeEmpty") },
    { status: "expired", heading: t("expiredHeading"), empty: "" },
    { status: "rented", heading: t("rentedHeading"), empty: t("rentedEmpty") },
    { status: "archived", heading: t("archivedHeading"), empty: t("archivedEmpty") },
    { status: "draft", heading: t("draftHeading"), empty: "" },
  ];

  return (
    <main className="flex-1 py-14">
      <div className="mx-auto max-w-[760px] px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mb-1 font-display text-3xl font-semibold text-ink">{t("heading")}</h1>
            <p className="text-ink-soft">{t("subhead")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(adSpotCount ?? 0) > 0 && (
              <Link
                href="/my-ads"
                className="rounded-md border border-ink px-4 py-2.5 text-sm font-semibold text-ink transition-[transform] hover:-translate-y-px hover:border-brass hover:text-brass-deep"
              >
                {t("myAds")}
              </Link>
            )}
            <Link
              href="/post"
              className="rounded-md border border-canvas-deep px-4 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-olive hover:text-olive-deep"
            >
              {t("postHome")}
            </Link>
            <Link
              href="/post-car"
              className="rounded-md border border-canvas-deep px-4 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-olive hover:text-olive-deep"
            >
              {t("postCar")}
            </Link>
            <Link
              href="/post-product"
              className="rounded-md border border-canvas-deep px-4 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-olive hover:text-olive-deep"
            >
              {t("postProduct")}
            </Link>
            <Link
              href="/post-service"
              className="rounded-md bg-brass px-4 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
            >
              {t("postService")}
            </Link>
          </div>
        </div>

        {profile && (
          <div className="mb-10">
            <ProfileEditor profile={profile} />
          </div>
        )}

        {traffic && (liveAds.length > 0 || traffic.byAd.size > 0) && <TrafficSection traffic={traffic} ads={liveAds} />}

        {businesses && businesses.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-3 font-display text-lg font-semibold text-ink">
              {t("businessesHeading")}
              <span className="ml-2 rounded-full bg-canvas-deep px-2 py-0.5 align-middle font-mono text-xs text-ink-soft">
                {businesses.length}
              </span>
            </h2>
            <div className="flex flex-col gap-2.5">
              {businesses.map((business) => {
                const live = business.status === "active" && business.is_active;
                const state = live
                  ? t("businessLive")
                  : business.consent_status === "pending"
                    ? t("businessWaitingConsent")
                    : business.status === "draft"
                      ? t("businessWaitingPayment")
                      : t("businessHidden");
                return (
                  <div
                    key={business.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-canvas-deep bg-paper p-4"
                  >
                    <div className="min-w-0">
                      <Link href={`/businesses/${business.id}`} className="font-semibold text-ink hover:underline">
                        {business.name}
                      </Link>
                      <p className="font-mono text-xs text-ink-soft">
                        {business.city} · <span className={live ? "text-olive-deep" : "text-rust"}>{state}</span>
                      </p>
                    </div>
                    <Link
                      href={`/edit-business/${business.id}`}
                      className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                    >
                      {t("edit")}
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {groups.map(({ status, heading, empty }) => {
          const rows = listings.filter((listing) => listing.status === status);
          // No empty "stuck submissions" or "expired" sections — both are
          // the exception, not something every poster needs to see.
          if ((status === "draft" || status === "expired") && rows.length === 0) return null;
          return (
            <section key={status} className="mb-8">
              <h2 className="mb-3 font-display text-lg font-semibold text-ink">
                {heading}
                {rows.length > 0 && (
                  <span className="ml-2 rounded-full bg-canvas-deep px-2 py-0.5 align-middle font-mono text-xs text-ink-soft">
                    {rows.length}
                  </span>
                )}
              </h2>
              {rows.length === 0 ? (
                <p className="text-sm text-ink-soft">{empty}</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {rows.map((listing) => (
                    <div
                      key={listing.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-canvas-deep bg-paper p-4"
                    >
                      <div className="min-w-0">
                        <Link
                          href={listingHref(listing)}
                          className="font-semibold text-ink hover:underline"
                        >
                          {listingLabel(listing)}
                        </Link>
                        <p className="font-mono text-xs text-ink-soft">
                          {formatListingPrice(listing)}
                          {listing.type === "rental" && listing.offerType === "rent" ? t("perMonth") : ""}
                          {listing.type === "rental" && listing.offerType === "temporary" ? t("perNight") : ""} · {listing.city} ·{" "}
                          {t("viewCount", { count: listing.viewCount })}
                        </p>
                        {status === "active" && listing.expiresAt && (
                          <p className="font-mono text-xs text-ink-soft/80">
                            {t("expiresOn", { date: expiryFormatter.format(new Date(listing.expiresAt)) })}
                          </p>
                        )}
                        {status === "expired" && (
                          <p className="text-xs text-rust">{t("expiredNote")}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={`/edit-listing/${listing.id}`}
                          className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                        >
                          {t("edit")}
                        </Link>
                        {/* "List another like this one" — a new home with
                            these details filled in (2026-11-25, for
                            companies with many similar places). */}
                        {listing.type === "rental" && (
                          <Link
                            href={`/post?${listing.offerType === "rent" ? "" : `for=${listing.offerType}&`}copy=${listing.id}`}
                            className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                          >
                            {t("copy")}
                          </Link>
                        )}
                        {(status === "expired" ||
                          (status === "active" &&
                            listing.expiresAt &&
                            new Date(listing.expiresAt).getTime() - now <= RENEW_WINDOW_MS)) && (
                          <form action={renewMyListing}>
                            <input type="hidden" name="id" value={listing.id} />
                            <button
                              type="submit"
                              className="rounded-md bg-brass px-3 py-1.5 text-xs font-semibold text-paper hover:bg-brass-deep"
                            >
                              {t("renew")}
                            </button>
                          </form>
                        )}
                        {status === "active" && (
                          <form action={markMyListingRented}>
                            <input type="hidden" name="id" value={listing.id} />
                            <button
                              type="submit"
                              className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                            >
                              {listing.type === "car" || listing.type === "product" || listing.offerType === "sale"
                                ? t("markSold")
                                : listing.type === "service" || listing.offerType === "temporary"
                                  ? t("markUnavailable")
                                  : t("markRented")}
                            </button>
                          </form>
                        )}
                        {(status === "active" || status === "rented" || status === "draft" || status === "expired") && (
                          <form action={archiveMyListing}>
                            <input type="hidden" name="id" value={listing.id} />
                            <button
                              type="submit"
                              className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-rust hover:text-rust"
                            >
                              {status === "draft" ? t("discard") : t("withdraw")}
                            </button>
                          </form>
                        )}
                        {status === "archived" && (
                          <form action={resubmitMyListing}>
                            <input type="hidden" name="id" value={listing.id} />
                            <button
                              type="submit"
                              className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                            >
                              {t("postAgain")}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </main>
  );
}
