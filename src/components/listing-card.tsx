// src/components/listing-card.tsx
// A single listing in the browse grid — ported from the ".g-card" rules in
// /design-reference/milhaus-landing-mockup.html, and simplified on
// 2026-12-29 (see card-photo.tsx).

import { useTranslations } from "next-intl";
import { CardChipRow } from "@/components/card-chip-row";
import { CardPhoto } from "@/components/card-photo";
import { FavoriteButton } from "@/components/favorite-button";
import { Link } from "@/i18n/navigation";
import type { AmenityKey } from "@/lib/amenities";
import { isPriceOnRequest } from "@/lib/home-price";
import { NEARBY_AMENITY_KEYS, type NearbyAmenityKey } from "@/lib/nearby-amenities";
import type { Listing } from "@/lib/types";

// Homes and services price in EUR (actual German rents/quotes); cars and
// items for sale price in USD (Terry's split — see ListingCard's sibling
// car/product card components). The posting fee charged to list
// something is separate again and always EUR (see getPostingPrice).
// Kept as en-US formatting in both languages on purpose: the price
// format isn't part of what changes with the language toggle.
const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

export function ListingCard({
  listing,
  photoGradient,
  aspectClassName = "aspect-[3/2]",
  isFavorited,
  priority,
}: {
  listing: Listing;
  photoGradient: string;
  /** 3:2 on every page since 2026-12-29 (was 4:3 on Homes, 16:9 on the
   * homepage), so cards look the same everywhere. */
  aspectClassName?: string;
  /** undefined = don't render the heart at all (e.g. my-listings, a
   * seller's own profile — favoriting your own listing isn't a thing);
   * a real boolean = render it, filled or not. */
  isFavorited?: boolean;
  /** Set on the first card of the homepage's Featured Homes row — it's
   * the page's actual LCP element (first section below the hero), and
   * without this Next.js lazy-loads it and flags it as hurting LCP.
   * Every other caller leaves this unset. */
  priority?: boolean;
}) {
  const t = useTranslations("ListingCard");
  const tAmenities = useTranslations("Amenities");
  const tNearby = useTranslations("NearbyAmenities");
  const isRented = listing.status === "rented";
  const isForSale = listing.offerType === "sale";
  // Temporary living (2026-11-25): priced per night, and says how many
  // it sleeps — the first thing a family on a PCS move checks.
  const isTemporary = listing.offerType === "temporary";

  // One label on the photo at most, the most useful one (2026-12-29, see
  // card-photo.tsx). "Available" isn't shown any more: nearly every card had it.
  // Off the market says so first; For rent isn't labelled, the "/ mo" says it.
  // What kind of home it is comes with "Featured" or "New" in the same
  // label ("Short stay · New"), because the homepage shows rentals, homes
  // for sale and short stays in one row (2026-12-29).
  const kind = isForSale ? t("forSaleBadge") : isTemporary ? t("temporaryBadge") : null;
  const highlight = listing.isFeatured ? t("featuredBadge") : listing.isNew ? t("newBadge") : null;
  const label = isRented
    ? isForSale ? t("sold") : t("rented")
    : [kind, highlight].filter(Boolean).join(" · ") || null;
  const facts = [
    `${listing.bedrooms} ${t("bed")}`,
    `${listing.bathrooms} ${t("bath")}`,
    ...(listing.sizeSqm != null ? [`${listing.sizeSqm} m²`] : []),
    ...(isTemporary && listing.maxGuests != null ? [t("sleeps", { count: listing.maxGuests })] : []),
    ...(listing.amenities.includes("furnished") ? [tAmenities("furnished")] : []),
  ];
  // Who may rent it: not on a home for sale, anyone can buy a house
  // (Terry, 2026-11-04).
  const availableTo =
    !isForSale && listing.availableTo && listing.availableTo !== "everyone"
      ? listing.availableTo === "military_only" ? t("availableToMilitaryOnly") : t("availableToMilitaryAndExpats")
      : null;

  return (
    // h-full on both: a card fills its grid row, so one with feature
    // chips doesn't stand taller than its neighbours (Featured Homes).
    <div className="group relative h-full">
      {isFavorited !== undefined && <FavoriteButton listingId={listing.id} isFavorited={isFavorited} />}
      <Link href={`/listings/${listing.id}`} className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
        <CardPhoto
          src={listing.photos[0]}
          alt={`${listing.bedrooms}-bedroom home in ${listing.city}`}
          label={label}
          gradient={photoGradient}
          noPhotoLabel={t("noPhotoYet")}
          aspectClassName={aspectClassName}
          priority={priority}
          faded={isRented}
        />
        {/* Everything in a listing — cards and detail pages, every type —
            is in the body font (Charlie, 2026-11-06). */}
        <div className="px-0.5 pt-3.5 font-body">
          <p className="text-[1.15rem] font-bold leading-snug text-ink">
            {isPriceOnRequest(listing.priceEurMonth)
              ? t("priceOnRequest")
              : `${currencyFormatter.format(listing.priceEurMonth)}${isForSale ? "" : ` ${isTemporary ? t("perNight") : t("perMonth")}`}`}
          </p>
          <p className="mt-0.5 truncate font-medium text-ink">
            {listing.city}
            {listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}
          </p>
          <p className="mt-0.5 text-[0.92rem] text-ink-soft">{facts.join(" · ")}</p>
          {availableTo && <p className="mt-0.5 text-[0.92rem] font-medium text-brass">{availableTo}</p>}
          {/* Only what the lister starred themselves, one line (CardChipRow).
              Their first features used to fill in when they'd starred none. */}
          {listing.highlights.length > 0 && (
            <CardChipRow
              chips={listing.highlights
                .filter((key) => !(isForSale && key === "pet_friendly"))
                .map((key) =>
                  (NEARBY_AMENITY_KEYS as string[]).includes(key)
                    ? { key, label: tNearby(key as NearbyAmenityKey) }
                    : { key, label: tAmenities(key as AmenityKey) },
                )}
            />
          )}
        </div>
      </Link>
    </div>
  );
}
