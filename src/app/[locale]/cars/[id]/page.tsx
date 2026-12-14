// src/app/[locale]/cars/[id]/page.tsx
// Car listing detail page — mirrors src/app/[locale]/listings/[id]/page.tsx
// (same photo gallery, same public SellerCard), swapped to car fields.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ListingPhotoGallery } from "@/components/listing-photo-gallery";
import { PostSections } from "@/components/post-sections";
import { ReportListingButton } from "@/components/report-listing-button";
import { SellerCard } from "@/components/seller-card";
import { Link } from "@/i18n/navigation";
import { recordListingView } from "@/lib/listing-views";
import { formatMileage, inUnit } from "@/lib/mileage";
import { getListingById, getSellerListings, getSellerProfile } from "@/lib/listings";
import { isAdminRole } from "@/lib/roles";
import { SITE_URL } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

type Params = Promise<{ id: string; locale: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.type !== "car") {
    return { title: "Listing not found", robots: { index: false, follow: false } };
  }

  const title = `${listing.year} ${listing.make} ${listing.model} · ${currencyFormatter.format(listing.priceEurMonth)}`;
  const description = listing.description || `${listing.year} ${listing.make} ${listing.model} for sale in ${listing.city}.`;
  return {
    ...pageMetadata({
      locale: await getLocale(),
      path: `/cars/${listing.id}`,
      title,
      description,
      images: listing.photos.slice(0, 1),
    }),
    robots: listing.status === "active" ? { index: true, follow: true } : { index: false, follow: false },
  };
}


export default async function CarDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.type !== "car") notFound();

  const t = await getTranslations("CarDetail");

  const isSold = listing.status === "rented";
  // Dealer pricing (Charlie, 2026-12-01 — Bavarian Motor Cars' ask): the
  // saving is worked out here, never stored, so it always matches.
  const saving =
    listing.originalPrice != null && listing.originalPrice > listing.priceEurMonth
      ? listing.originalPrice - listing.priceEurMonth
      : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user?.id === listing.ownerId;
  // Charlie's own account is "owner" role (admin-equivalent, see
  // src/lib/roles.ts), not the lister on any real listing — he can't
  // see the view count at all without this, since isOwner alone would
  // never be true for him on someone else's listing.
  let isAdminViewer = false;
  if (user && !isOwner) {
    const { data: viewerProfile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    isAdminViewer = isAdminRole(viewerProfile?.role);
  }
  const canSeeViewCount = isOwner || isAdminViewer;
  await recordListingView(listing.id, user?.id ?? null, listing.ownerId);

  const [seller, otherListings] = await Promise.all([
    getSellerProfile(listing.ownerId),
    getSellerListings(listing.ownerId, listing.id),
  ]);

  // Structured data for search/AI answer engines — same reasoning as the
  // rental detail page's RealEstateListing block, Vehicle is schema.org's
  // equivalent for a car for sale.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Vehicle",
    name: listing.title || `${listing.year} ${listing.make} ${listing.model}`,
    description: listing.description || undefined,
    url: `${SITE_URL}/cars/${listing.id}`,
    datePosted: listing.createdAt,
    image: listing.photos.length > 0 ? listing.photos : undefined,
    manufacturer: listing.make || undefined,
    model: listing.model || undefined,
    vehicleModelDate: listing.year || undefined,
    mileageFromOdometer: listing.mileageKm
      ? listing.mileageUnit === "mi"
        ? { "@type": "QuantitativeValue", value: inUnit(listing.mileageKm, "mi"), unitCode: "SMI" }
        : { "@type": "QuantitativeValue", value: listing.mileageKm, unitCode: "KMT" }
      : undefined,
    itemCondition:
      listing.condition === "new"
        ? "https://schema.org/NewCondition"
        : listing.condition === "used"
          ? "https://schema.org/UsedCondition"
          : undefined,
    offers: {
      "@type": "Offer",
      price: listing.priceEurMonth,
      priceCurrency: "USD",
      availability: isSold ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Milhaus", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Cars", item: `${SITE_URL}/cars` },
      {
        "@type": "ListItem",
        position: 3,
        name: listing.title || `${listing.year} ${listing.make} ${listing.model}`,
        item: `${SITE_URL}/cars/${listing.id}`,
      },
    ],
  };

  return (
    <main className="flex-1 py-10">
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <div className="mx-auto max-w-[860px] px-8">
        <Link href="/cars" className="mb-6 inline-block text-sm text-ink-soft hover:text-ink">
          {t("backToCars")}
        </Link>

        <ListingPhotoGallery
          photos={listing.photos}
          alt={`${listing.year} ${listing.make} ${listing.model}`}
        />

        <div className="mt-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-body text-3xl font-semibold text-ink">
              {listing.year} {listing.make} {listing.model}
            </h1>
            <p className="mt-1 text-ink-soft">
              {listing.city}
              {listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}
            </p>
            {listing.bases && listing.bases.length > 1 && (
              <p className="mt-0.5 text-sm text-ink-soft/80">
                {t("availableAt")} {listing.bases.join(", ")}
              </p>
            )}
          </div>
          <div className="text-right">
            <div className="font-body text-2xl font-semibold text-ink">
              {currencyFormatter.format(listing.priceEurMonth)}
            </div>
            {saving != null && (
              <p className="font-body text-sm text-ink-soft">
                <s>{t("originalPrice", { amount: currencyFormatter.format(listing.originalPrice!) })}</s>{" "}
                <span className="font-semibold text-brass">{t("youSave", { amount: currencyFormatter.format(saving) })}</span>
              </p>
            )}
            {listing.outTheDoorPrice != null && (
              <p className="font-body text-sm text-charcoal">
                {t("outTheDoor", { amount: currencyFormatter.format(listing.outTheDoorPrice) })}
              </p>
            )}
            <span
              className={`mt-1 inline-block rounded-[3px] px-2 py-0.5 font-body text-[0.7rem] font-semibold uppercase tracking-wider ${
                isSold ? "bg-rust/10 text-rust line-through" : "bg-olive/15 text-olive-deep"
              }`}
            >
              {isSold ? t("sold") : t("availableStatus")}
            </span>
            {canSeeViewCount && (
              <p className="mt-1 font-body text-xs text-ink-soft">{t("viewCount", { count: listing.viewCount })}</p>
            )}
          </div>
        </div>

        {(listing.mileageKm != null || listing.condition) && (
          <div className="mt-6 flex gap-6 border-y border-canvas-deep py-4 font-body text-sm text-charcoal/80">
            {listing.condition === "new" && <span>{t("conditionNew")}</span>}
            {listing.condition === "used" && <span>{t("conditionUsed")}</span>}
            {/* Miles, km in brackets (Terry, 2026-12-07). */}
            {listing.mileageKm != null && <span>{formatMileage(listing.mileageKm, true)}</span>}
          </div>
        )}

        {listing.packages.length > 0 && (
          <div className="mt-6">
            <h2 className="font-body text-base font-semibold text-ink">{t("packages")}</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {listing.packages.map((name) => (
                <li key={name} className="rounded-[3px] bg-canvas-deep px-2.5 py-1 font-body text-sm text-ink">
                  {name}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* About this car / Features & equipment / Good to know
            (Charlie's layout email, 2026-12-14). Features are one per
            line, in two columns. Older cars have everything in the first. */}
        <PostSections
          showAllLabel={t("showAllFeatures")}
          sections={[
            { icon: "car", heading: t("sectionAbout"), text: listing.description },
            { icon: "list", heading: t("sectionFeatures"), text: listing.featuresText, asList: true },
            { icon: "info", heading: t("sectionGoodToKnow"), text: listing.goodToKnow },
          ]}
        />

        {seller && (
          <SellerCard
            seller={seller}
            ownerId={listing.ownerId}
            listingTitle={`${listing.year} ${listing.make} ${listing.model}`}
            otherListings={otherListings}
          />
        )}

        <ReportListingButton listingId={listing.id} returnPath={`/cars/${listing.id}`} />
      </div>
    </main>
  );
}
