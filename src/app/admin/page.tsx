// src/app/admin/page.tsx
// Admin dashboard (build order step 7) — Charlie's daily tool. Two things:
// a queue of submissions waiting on him, and a table of everything
// currently live with one-click status changes. Deliberately not much
// more than that — "genuinely simple... Charlie is non-technical and will
// use this daily" per CLAUDE.md.

import { formatMileage } from "@/lib/mileage";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  approveListing,
  archiveListing,
  grantFreeThirtyDays,
  markRented,
  rejectListing,
  relistListing,
  setFeatured,
} from "@/app/admin/actions";
import { PostedDate } from "@/components/posted-date";
import { TakedownForm } from "@/components/takedown-form";
import { getOpenReports } from "@/lib/listing-reports";
import { getArchivedListings, getLiveListings, getPendingListings } from "@/lib/listings";
import { getAllProfiles } from "@/lib/profiles";
import { addressLine } from "@/lib/home-address";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";

export const metadata: Metadata = {
  title: "Admin",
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

function formatListingPrice(listing: Pick<Listing, "type" | "priceEurMonth">): string {
  const formatter = listing.type === "car" || listing.type === "product" ? usdFormatter : eurFormatter;
  return formatter.format(listing.priceEurMonth);
}

const dateFormatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  const [
    pending,
    live,
    archived,
    reports,
    profiles,
    { count: openWithdrawals },
    { count: openContactMessages },
    { count: openServiceRequests },
    { count: waitingEvents },
  ] = await Promise.all([
    getPendingListings(),
    getLiveListings(),
    getArchivedListings(),
    getOpenReports(),
    getAllProfiles(),
    // Withdrawal requests (2026-11-09 legal pass) have a 14-day refund
    // deadline, so the open count shows on the button like Reports.
    supabase.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
    // Contact-page messages (Charlie's ask, 2026-11-09), counted the same way.
    supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "open"),
    // Milhaus Service pop-up requests (2026-11-09) share the Messages button.
    supabase.from("service_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
    // Events visitors sent in, waiting to be approved (2026-12-29).
    supabase.from("events").select("id", { count: "exact", head: true }).eq("pending", true),
  ]);
  const openMessages = (openContactMessages ?? 0) + (openServiceRequests ?? 0);
  // Charlie: "who posted this" under the city/base line, both tables —
  // listings themselves only carry an ownerId, not a name, so this
  // builds the lookup once rather than a per-row query.
  const posterNameById = new Map(profiles.map((p) => [p.id, p.displayName ?? p.contactEmail ?? "Unknown"]));

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[900px] px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Admin</h1>
            <p className="text-ink-soft">Review submissions and manage what&apos;s live.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Everything Charlie manages, grouped together — kept apart
                from "+ Add listing" below (a different kind of action, not
                a management page) by a visual gap + divider rather than
                leaving all seven buttons the same flat row. */}
            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin/reports"
                className="relative rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Reports
                {reports.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-rust px-2 py-0.5 align-middle font-mono text-xs font-semibold text-paper">
                    {reports.length}
                  </span>
                )}
              </Link>
              <Link
                href="/admin/withdrawals"
                className="relative rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Withdrawals
                {(openWithdrawals ?? 0) > 0 && (
                  <span className="ml-1.5 rounded-full bg-rust px-2 py-0.5 align-middle font-mono text-xs font-semibold text-paper">
                    {openWithdrawals}
                  </span>
                )}
              </Link>
              <Link
                href="/admin/messages"
                className="relative rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Messages
                {openMessages > 0 && (
                  <span className="ml-1.5 rounded-full bg-rust px-2 py-0.5 align-middle font-mono text-xs font-semibold text-paper">
                    {openMessages}
                  </span>
                )}
              </Link>
              {/* Dealers whose ads Charlie runs for them (2026-12-28). */}
              <Link
                href="/admin/dealers"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Dealers
              </Link>
              {/* Who gets requests from a car's page (2026-12-30). */}
              <Link
                href="/admin/partners"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Finance &amp; insurance
              </Link>
              <Link
                href="/admin/users"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Users
              </Link>
              {/* Views and contact clicks per seller (2026-12-28). */}
              <Link
                href="/admin/traffic"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Traffic
              </Link>
              <Link
                href="/admin/social"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Instagram photos
              </Link>
              <Link
                href="/admin/pricing"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Pricing
              </Link>
              {/* Free-posting promotion and its banner (2026-11-11). */}
              <Link
                href="/admin/promotion"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Promotion
              </Link>
              <Link
                href="/admin/businesses"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Businesses
              </Link>
              <Link
                href="/admin/ads"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Ad slots
              </Link>
              <Link
                href="/admin/ads/orders"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Ad orders
              </Link>
              <Link
                href="/admin/events"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Events
                {(waitingEvents ?? 0) > 0 && (
                  <span className="ml-1.5 rounded-full bg-rust px-2 py-0.5 align-middle font-mono text-xs font-semibold text-paper">
                    {waitingEvents}
                  </span>
                )}
              </Link>
              {/* Checks the site's email settings and sends a test (2026-11-17). */}
              <Link
                href="/admin/email-check"
                className="rounded-md border border-canvas-deep px-5 py-2.5 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-ink hover:text-ink"
              >
                Email check
              </Link>
            </div>
            <div className="mx-1 hidden h-7 w-px bg-canvas-deep sm:block" aria-hidden="true" />
            <Link
              href="/admin/listings/new"
              className="rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
            >
              + Add listing
            </Link>
          </div>
        </div>

        <section className="mb-14">
          <h2 className="mb-4 font-display text-xl font-semibold text-ink">
            Needs review
            {pending.length > 0 && (
              <span className="ml-2 rounded-full bg-brass px-2.5 py-0.5 align-middle font-mono text-xs font-semibold text-paper">
                {pending.length}
              </span>
            )}
          </h2>

          {pending.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing waiting on you right now.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {pending.map((listing) => {
                const isCar = listing.type === "car";
                const isProduct = listing.type === "product";
                const isService = listing.type === "service";
                const isRental = listing.type === "rental";
                const typeLabel = isCar ? "Car" : isProduct ? "Item" : isService ? "Service" : "Rental";
                return (
                <div
                  key={listing.id}
                  className="flex flex-col gap-4 rounded-md border border-canvas-deep bg-paper p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-ink">
                        <span className="mr-2 rounded-full bg-canvas-deep px-2 py-0.5 align-middle font-mono text-[0.6rem] uppercase tracking-wider text-ink-soft">
                          {typeLabel}
                        </span>
                        {isCar ? `${listing.year} ${listing.make} ${listing.model}` : listing.title}
                      </p>
                      <p className="text-sm text-ink-soft">
                        {isRental ? addressLine({ street: listing.address, postalCode: listing.postalCode, city: listing.city }) : listing.city}
                        {listing.base ? ` · ${listing.base}` : ""}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-3 font-mono text-xs text-charcoal/80">
                        <span>
                          {listing.priceIsEstimate ? "from " : ""}
                          {formatListingPrice(listing)}
                          {isRental && listing.offerType === "rent" ? "/mo" : ""}
                          {listing.offerType === "sale" ? " · for sale" : ""}
                          {listing.offerType === "temporary" ? "/night · temporary" : ""}
                        </span>
                        {isCar ? (
                          listing.mileageKm != null && <span>{formatMileage(listing.mileageKm)}</span>
                        ) : isProduct ? (
                          <>
                            {listing.productCategory && <span>{listing.productCategory}</span>}
                            {listing.condition && <span>{listing.condition}</span>}
                          </>
                        ) : isService ? (
                          <>
                            {listing.serviceCategory && <span>{listing.serviceCategory}</span>}
                          </>
                        ) : (
                          <>
                            <span>{listing.bedrooms} bed</span>
                            <span>{listing.bathrooms} bath</span>
                          </>
                        )}
                        <span className="text-ink-soft">
                          Submitted <PostedDate at={listing.createdAt} inline />
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-start gap-2">
                      <Link
                        href={`/edit-listing/${listing.id}`}
                        className="rounded-md border border-canvas-deep px-4 py-2 text-sm font-semibold text-ink-soft transition-[transform] hover:-translate-y-px hover:border-olive hover:text-olive-deep"
                      >
                        Edit
                      </Link>
                      <form action={approveListing}>
                        <input type="hidden" name="id" value={listing.id} />
                        <button
                          type="submit"
                          className="rounded-md bg-olive px-4 py-2 text-sm font-semibold text-paper transition-[transform] hover:-translate-y-px"
                        >
                          Approve
                        </button>
                      </form>
                      <TakedownForm
                        action={rejectListing}
                        listingId={listing.id}
                        buttonLabel="Reject…"
                        submitLabel="Reject and email the poster"
                      />
                    </div>
                  </div>

                  {/* Full content, not just the summary fields above — an
                      admin approving sight-unseen was the actual gap this
                      closes: what if the photos or description don't match
                      what the fields claim? */}
                  {listing.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {listing.photos.map((url, i) => (
                        <Image
                          key={url}
                          src={url}
                          alt={`Photo ${i + 1}`}
                          width={96}
                          height={96}
                          className="h-24 w-24 rounded-md border border-canvas-deep object-cover"
                        />
                      ))}
                    </div>
                  )}
                  {listing.description && (
                    <p className="max-w-[70ch] whitespace-pre-line border-t border-canvas-deep pt-3 text-sm text-charcoal/90">
                      {listing.description}
                    </p>
                  )}
                </div>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-4 font-display text-xl font-semibold text-ink">Live listings</h2>

          {live.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing live yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-canvas-deep bg-paper">
              <table className="w-full min-w-[740px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-canvas-deep text-left font-mono text-xs uppercase tracking-wider text-ink-soft/75">
                    <th className="px-4 py-3 font-medium">Listing</th>
                    <th className="px-4 py-3 font-medium">Posted</th>
                    <th className="px-4 py-3 font-medium">Price</th>
                    <th className="px-4 py-3 font-medium">Views</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {live.map((listing) => (
                    <tr key={listing.id} className="border-b border-canvas-deep last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">
                          {listing.isFeatured && <span className="mr-1 text-brass">★</span>}
                          <span className="mr-1.5 rounded-full bg-canvas-deep px-1.5 py-0.5 align-middle font-mono text-[0.58rem] uppercase tracking-wider text-ink-soft">
                            {listing.type === "car"
                              ? "Car"
                              : listing.type === "service"
                                ? "Service"
                                : listing.type === "product"
                                  ? "Item"
                                  : "Home"}
                          </span>
                          {listing.title}
                        </p>
                        <p className="text-xs text-ink-soft">
                          {listing.city}
                          {listing.base ? ` · ${listing.base}` : ""}
                        </p>
                        <p className="text-xs text-ink-soft/70">{posterNameById.get(listing.ownerId) ?? "Unknown"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <PostedDate at={listing.createdAt} />
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {formatListingPrice(listing)}
                        {listing.type === "rental" && listing.offerType === "rent" ? "/mo" : ""}
                        {listing.offerType === "sale" ? " · for sale" : ""}
                        {listing.offerType === "temporary" ? "/night · temporary" : ""}
                      </td>
                      <td className="px-4 py-3 font-mono text-ink-soft">{listing.viewCount}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-[3px] px-2 py-0.5 font-mono text-[0.66rem] font-semibold uppercase tracking-wider ${
                            listing.status === "rented"
                              ? "bg-rust/10 text-rust"
                              : "bg-olive/15 text-olive-deep"
                          }`}
                        >
                          {listing.status === "rented" ? soldWording(listing) : listing.status}
                        </span>
                        {listing.status === "active" && listing.expiresAt && (
                          <p className="mt-1 text-xs text-ink-soft">
                            until {dateFormatter.format(new Date(listing.expiresAt))}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap items-start justify-end gap-2">
                          <Link
                            href={`/edit-listing/${listing.id}`}
                            className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                          >
                            Edit
                          </Link>
                          {listing.status === "active" && (
                            <form action={setFeatured}>
                              <input type="hidden" name="id" value={listing.id} />
                              <input type="hidden" name="isFeatured" value={(!listing.isFeatured).toString()} />
                              <button
                                type="submit"
                                className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${
                                  listing.isFeatured
                                    ? "border-brass bg-brass/15 text-brass-deep"
                                    : "border-canvas-deep text-ink-soft hover:border-brass hover:text-brass-deep"
                                }`}
                              >
                                {listing.isFeatured ? "★ Featured" : "☆ Feature"}
                              </button>
                            </form>
                          )}
                          {listing.status === "active" && (
                            <form action={grantFreeThirtyDays}>
                              <input type="hidden" name="id" value={listing.id} />
                              <button
                                type="submit"
                                title="Another 30 days on the site, no charge to the poster"
                                className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                              >
                                +30 days free
                              </button>
                            </form>
                          )}
                          {listing.status === "active" && (
                            <form action={markRented}>
                              <input type="hidden" name="id" value={listing.id} />
                              <button
                                type="submit"
                                className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                              >
                                {soldWording(listing) === "rented"
                                  ? "Mark rented"
                                  : soldWording(listing) === "sold"
                                    ? "Mark sold"
                                    : "Mark unavailable"}
                              </button>
                            </form>
                          )}
                          <TakedownForm
                            action={archiveListing}
                            listingId={listing.id}
                            buttonLabel="Archive…"
                            submitLabel="Take it down"
                            small
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="mt-14">
          <h2 className="mb-4 font-display text-xl font-semibold text-ink">Archived</h2>
          <p className="mb-4 text-sm text-ink-soft">
            Off the site — a rejected submission, a house that came off the market, or a listing
            that expired after 30 days without being renewed. Relist to bring one back live (for
            another 30 days) if it&apos;s available again.
          </p>

          {archived.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing archived.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-canvas-deep bg-paper">
              <table className="w-full min-w-[740px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-canvas-deep text-left font-mono text-xs uppercase tracking-wider text-ink-soft/75">
                    <th className="px-4 py-3 font-medium">Listing</th>
                    <th className="px-4 py-3 font-medium">Posted</th>
                    <th className="px-4 py-3 font-medium">Price</th>
                    <th className="px-4 py-3 font-medium">Views</th>
                    <th className="px-4 py-3 font-medium">Archived</th>
                    <th className="px-4 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {archived.map((listing) => (
                    <tr key={listing.id} className="border-b border-canvas-deep last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">
                          {listing.status === "expired" && (
                            <span className="mr-1.5 rounded-full bg-rust/10 px-1.5 py-0.5 align-middle font-mono text-[0.58rem] uppercase tracking-wider text-rust">
                              Expired
                            </span>
                          )}
                          {listing.title}
                        </p>
                        <p className="text-xs text-ink-soft">
                          {listing.city}
                          {listing.base ? ` · ${listing.base}` : ""}
                        </p>
                        <p className="text-xs text-ink-soft/70">{posterNameById.get(listing.ownerId) ?? "Unknown"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <PostedDate at={listing.createdAt} />
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {formatListingPrice(listing)}
                      </td>
                      <td className="px-4 py-3 font-mono text-ink-soft">{listing.viewCount}</td>
                      <td className="px-4 py-3 text-xs text-ink-soft">
                        {dateFormatter.format(new Date(listing.statusChangedAt))}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                        <Link
                          href={`/edit-listing/${listing.id}`}
                          className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                        >
                          Edit
                        </Link>
                        {/* An expired listing's Relist *is* the free 30 days —
                            labeled as such so Charlie knows the poster isn't
                            charged for it. */}
                        <form action={listing.status === "expired" ? grantFreeThirtyDays : relistListing}>
                          <input type="hidden" name="id" value={listing.id} />
                          <button
                            type="submit"
                            className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                          >
                            {listing.status === "expired" ? "+30 days free" : "Relist"}
                          </button>
                        </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

// The "rented" status reads differently per kind of listing — same
// split as My listings' button: a home for sale, a car or an item is
// sold, a service is unavailable, only a home for rent is rented.
function soldWording(listing: Listing): "rented" | "sold" | "unavailable" {
  if (listing.type === "service") return "unavailable";
  if (listing.type === "rental" && listing.offerType === "rent") return "rented";
  // Temporary living (2026-11-25): a place that's booked up, not rented out.
  if (listing.offerType === "temporary") return "unavailable";
  return "sold";
}
