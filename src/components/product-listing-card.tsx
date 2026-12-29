// src/components/product-listing-card.tsx
// A single item in the /products browse grid — same pattern as
// car-listing-card.tsx (separate component per type rather than
// branching ListingCard, since the field sets don't overlap enough to
// stay readable in one component).

import { useTranslations } from "next-intl";
import { CardPhoto } from "@/components/card-photo";
import { FavoriteButton } from "@/components/favorite-button";
import { Link } from "@/i18n/navigation";
import { CONDITION_LABELS, type ConditionKey } from "@/lib/product-categories";
import type { Listing } from "@/lib/types";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function ProductListingCard({
  listing,
  photoGradient,
  aspectClassName = "aspect-square",
  isFavorited,
  priority,
}: {
  listing: Listing;
  photoGradient: string;
  /** Square (1:1) by default, as seller profile pages show it. The
   * Buy & Sell page (/products, back since 2026-12-12) passes 4:3 so its
   * cards match Homes and Cars. */
  aspectClassName?: string;
  /** undefined = don't render the heart at all. */
  isFavorited?: boolean;
  /** Set on whichever card in a row is the actual LCP candidate — see
   * ListingCard's same prop for why this isn't just "index 0". */
  priority?: boolean;
}) {
  const t = useTranslations("ProductCard");
  const isSold = listing.status === "rented"; // same status column as every listing type; "rented" means "off the market"

  // One label on the photo at most, the most useful one (2026-12-29, see
  // card-photo.tsx). "Available" isn't shown any more: nearly every card had it.
  const label = isSold
    ? t("sold")
    : listing.isFeatured
      ? t("featuredBadge")
      : listing.condition === "like_new"
        ? t("likeNew")
        : null;

  return (
    // h-full on both: fills its grid row, so cards with more spec badges
    // don't stand taller than their neighbours (same as ListingCard).
    <div className="group relative h-full">
      {isFavorited !== undefined && <FavoriteButton listingId={listing.id} isFavorited={isFavorited} />}
      <Link href={`/products/${listing.id}`} className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
        <CardPhoto
          src={listing.photos[0]}
          alt={listing.title}
          label={label}
          gradient={photoGradient}
          noPhotoLabel={t("noPhotoYet")}
          aspectClassName={aspectClassName}
          priority={priority}
          faded={isSold}
        />
        {/* "Pick up" is on the item's own page only: it's true of every
            item here, so on the cards it said nothing (2026-12-29). */}
        <div className="px-0.5 pt-3.5 font-body">
          <p className="text-[1.15rem] font-bold leading-snug text-ink">{currencyFormatter.format(listing.priceEurMonth)}</p>
          <p className="mt-0.5 truncate font-medium text-ink">{listing.title}</p>
          <p className="mt-0.5 truncate text-[0.92rem] text-ink-soft">
            {[
              listing.condition ? CONDITION_LABELS[listing.condition as ConditionKey] ?? listing.condition : null,
              listing.city,
              listing.distanceToBase,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </Link>
    </div>
  );
}
