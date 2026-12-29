// src/components/car-listing-card.tsx
// A single car ad in the /cars browse grid. Deliberately a separate
// component from ListingCard rather than branching that one on type — a
// car's field set (year/make/model/mileage) and a rental's (bed/bath/
// features/highlights) don't overlap enough for one component to stay
// readable, and this way the working rental card is untouched.

import { useTranslations } from "next-intl";
import { CardPhoto } from "@/components/card-photo";
import { FavoriteButton } from "@/components/favorite-button";
import { Link } from "@/i18n/navigation";
import { formatMileage } from "@/lib/mileage";
import type { Listing } from "@/lib/types";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});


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
  // One label on the photo at most, the most useful one (2026-12-29, see
  // card-photo.tsx). "Available" isn't shown any more: nearly every card had it.
  const label = isSold
    ? t("sold")
    : listing.isFeatured
      ? t("featuredBadge")
      : saving != null
        ? t("save", { amount: currencyFormatter.format(saving) })
        : isNew
          ? t("new")
          : listing.lowMileage
            ? t("lowMileage")
            : null;
  const facts = [
    ...(listing.mileageKm != null ? [formatMileage(listing.mileageKm)] : []),
    ...(listing.transmission === "automatic" ? [t("automatic")] : listing.transmission === "manual" ? [t("manual")] : []),
    ...(listing.usSpec === true ? [t("usSpec")] : listing.usSpec === false ? [t("euSpec")] : []),
  ];

  return (
    // h-full on both: fills its grid row, so cards with more spec badges
    // don't stand taller than their neighbours (same as ListingCard).
    <div className="group relative h-full">
      {isFavorited !== undefined && <FavoriteButton listingId={listing.id} isFavorited={isFavorited} />}
      <Link href={`/cars/${listing.id}`} className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
        <CardPhoto
          src={listing.photos[0]}
          alt={`${listing.year} ${listing.make} ${listing.model}`}
          label={label}
          gradient={photoGradient}
          noPhotoLabel={t("noPhotoYet")}
          aspectClassName={aspectClassName}
          priority={priority}
          faded={isSold}
        />
        <div className="px-0.5 pt-3.5 font-body">
          <p className="text-[1.15rem] font-bold leading-snug text-ink">
            {currencyFormatter.format(listing.priceEurMonth)}
            {saving != null && (
              <s className="ml-2 text-[0.92rem] font-normal text-ink-soft">{currencyFormatter.format(listing.originalPrice!)}</s>
            )}
          </p>
          <p className="mt-0.5 truncate font-medium text-ink">
            {listing.year} {listing.make} {listing.model}
          </p>
          <p className="mt-0.5 text-[0.92rem] text-ink-soft">{facts.join(" · ")}</p>
          <p className="truncate text-[0.92rem] text-ink-soft">
            {listing.city}
            {listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}
          </p>
        </div>
      </Link>
    </div>
  );
}
