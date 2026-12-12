// src/components/product-listing-card.tsx
// A single item in the /products browse grid — same pattern as
// car-listing-card.tsx (separate component per type rather than
// branching ListingCard, since the field sets don't overlap enough to
// stay readable in one component).

import { useTranslations } from "next-intl";
import Image from "next/image";
import { FavoriteButton } from "@/components/favorite-button";
import { NoPhotoPlaceholder } from "@/components/no-photo-placeholder";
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

  return (
    // h-full on both: fills its grid row, so cards with more spec badges
    // don't stand taller than their neighbours (same as ListingCard).
    <div className="group relative h-full">
      {isFavorited !== undefined && <FavoriteButton listingId={listing.id} isFavorited={isFavorited} />}
      <Link
        href={`/products/${listing.id}`}
        className="block h-full overflow-hidden rounded-md border border-canvas-deep bg-paper transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(27,42,58,0.12)]"
      >
      <div className={`relative ${aspectClassName}`}>
        {listing.photos[0] ? (
          <Image
            src={listing.photos[0]}
            alt={listing.title}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
            priority={priority}
          />
        ) : (
          <NoPhotoPlaceholder gradient={photoGradient} label={t("noPhotoYet")} />
        )}
        {/* "★ Featured", same as the car and home cards (2026-11-10). */}
        {listing.isFeatured && (
          <span className="absolute left-2.5 top-2.5 rounded-[3px] bg-brass px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper">★ {t("featuredBadge")}</span>
        )}
      </div>
      <div className="px-4 pb-4 pt-3.5">
        <div className="mb-1 flex items-start justify-between">
          <span className="font-body text-[1.08rem] font-semibold text-ink">
            {currencyFormatter.format(listing.priceEurMonth)}
          </span>
          <span
            className={`rounded-[3px] px-2 py-0.5 font-body text-[0.66rem] font-semibold uppercase tracking-wider ${
              isSold ? "bg-rust/10 text-rust line-through" : "bg-olive/15 text-olive-deep"
            }`}
          >
            {isSold ? t("sold") : t("available")}
          </span>
        </div>

        <p className="mb-2 truncate text-[0.95rem] font-medium text-charcoal">{listing.title}</p>

        <div className="mb-2 flex flex-wrap gap-3 font-body text-[0.76rem] text-charcoal/80">
          {listing.condition && <span>{CONDITION_LABELS[listing.condition as ConditionKey] ?? listing.condition}</span>}
          <span>{listing.city}{listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {listing.condition === "like_new" && (
            <span className="rounded-[3px] bg-brass px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper">
              {t("likeNew")}
            </span>
          )}
          {/* Always shown, not conditional on any field — every item for
              sale here is self-listed with no shipping flow, so pickup
              is just a fact about every listing of this type. */}
          <span className="rounded-[3px] bg-canvas-deep px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-ink-soft">
            {t("pickUp")}
          </span>
        </div>
      </div>
      </Link>
    </div>
  );
}
