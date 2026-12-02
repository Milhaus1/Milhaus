// src/components/car-listing-card.tsx
// A single car ad in the /cars browse grid. Deliberately a separate
// component from ListingCard rather than branching that one on type — a
// car's field set (year/make/model/mileage) and a rental's (bed/bath/
// features/highlights) don't overlap enough for one component to stay
// readable, and this way the working rental card is untouched.

import { useTranslations } from "next-intl";
import Image from "next/image";
import { FavoriteButton } from "@/components/favorite-button";
import { NoPhotoPlaceholder } from "@/components/no-photo-placeholder";
import { Link } from "@/i18n/navigation";
import type { Listing } from "@/lib/types";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const mileageFormatter = new Intl.NumberFormat("en-US");

export function CarListingCard({
  listing,
  photoGradient,
  aspectClassName = "aspect-[16/9]",
  isFavorited,
  priority,
}: {
  listing: Listing;
  photoGradient: string;
  /** Cars' own category spec is 16:9 — the default. The homepage's
   * Featured sections override this to one shared ratio across Homes,
   * Cars and Businesses; the dedicated /cars page doesn't pass this, so it
   * keeps 16:9. */
  aspectClassName?: string;
  /** undefined = don't render the heart at all. */
  isFavorited?: boolean;
  /** Set on whichever card in a row is the actual LCP candidate — see
   * ListingCard's same prop for why this isn't just "index 0". */
  priority?: boolean;
}) {
  const t = useTranslations("CarCard");
  const isSold = listing.status === "rented"; // same status column as rentals; "rented" means "off the market" either way
  // A dealer's discount (Charlie, 2026-12-01): shown only when the
  // original price is really higher than the asking price.
  const saving =
    listing.originalPrice != null && listing.originalPrice > listing.priceEurMonth
      ? listing.originalPrice - listing.priceEurMonth
      : null;
  const isNew = listing.condition === "new";

  return (
    // h-full on both: fills its grid row, so cards with more spec badges
    // don't stand taller than their neighbours (same as ListingCard).
    <div className="group relative h-full">
      {isFavorited !== undefined && <FavoriteButton listingId={listing.id} isFavorited={isFavorited} />}
      <Link
        href={`/cars/${listing.id}`}
        className="block h-full overflow-hidden rounded-md border border-canvas-deep bg-paper transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(27,42,58,0.12)]"
      >
      <div className={`relative ${aspectClassName}`}>
        {listing.photos[0] ? (
          <Image
            src={listing.photos[0]}
            alt={`${listing.year} ${listing.make} ${listing.model}`}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
            priority={priority}
          />
        ) : (
          <NoPhotoPlaceholder gradient={photoGradient} label={t("noPhotoYet")} />
        )}
        {/* "★ Featured" on anything Charlie has featured in Admin (Terry's
            ask, 2026-11-10: featured items showed nothing to say so). */}
        {listing.isFeatured && (
          <span className="absolute left-2.5 top-2.5 rounded-[3px] bg-brass px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper">★ {t("featuredBadge")}</span>
        )}
      </div>
      <div className="px-4 pb-4 pt-3.5">
        <div className="mb-1 flex items-start justify-between">
          <span className="font-body text-[1.08rem] font-semibold text-ink">
            {currencyFormatter.format(listing.priceEurMonth)}
            {saving != null && (
              <s className="ml-1.5 text-[0.78rem] font-normal text-ink-soft">
                {currencyFormatter.format(listing.originalPrice!)}
              </s>
            )}
          </span>
          <span
            className={`rounded-[3px] px-2 py-0.5 font-body text-[0.66rem] font-semibold uppercase tracking-wider ${
              isSold ? "bg-rust/10 text-rust line-through" : "bg-olive/15 text-olive-deep"
            }`}
          >
            {isSold ? t("sold") : t("available")}
          </span>
        </div>

        <p className="mb-2 truncate text-[0.95rem] font-medium text-charcoal">
          {listing.year} {listing.make} {listing.model}
        </p>

        <div className="mb-2 flex flex-wrap gap-3 font-body text-[0.76rem] text-charcoal/80">
          {listing.mileageKm != null && (
            <span>{t("mileage", { km: mileageFormatter.format(listing.mileageKm) })}</span>
          )}
          <span>{listing.city}{listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}</span>
        </div>

        {(listing.usSpec != null || listing.transmission || listing.lowMileage || isNew || saving != null) && (
          <div className="flex flex-wrap gap-1.5">
            {saving != null && (
              <span className="rounded-[3px] bg-brass px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper">
                {t("save", { amount: currencyFormatter.format(saving) })}
              </span>
            )}
            {isNew && (
              <span className="rounded-[3px] bg-olive px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper">
                {t("new")}
              </span>
            )}
            {listing.lowMileage && (
              <span className="rounded-[3px] bg-brass px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper">
                {t("lowMileage")}
              </span>
            )}
            {listing.usSpec === true && (
              <span className="rounded-[3px] bg-ink px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper">
                {t("usSpec")}
              </span>
            )}
            {listing.usSpec === false && (
              <span className="rounded-[3px] bg-canvas-deep px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
                {t("euSpec")}
              </span>
            )}
            {listing.transmission === "automatic" && (
              <span className="rounded-[3px] bg-canvas-deep px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
                {t("automatic")}
              </span>
            )}
            {listing.transmission === "manual" && (
              <span className="rounded-[3px] bg-canvas-deep px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
                {t("manual")}
              </span>
            )}
          </div>
        )}
      </div>
      </Link>
    </div>
  );
}
