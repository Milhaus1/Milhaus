// src/app/[locale]/cars/[id]/page.tsx
// Car listing detail page — mirrors src/app/[locale]/listings/[id]/page.tsx
// (same photo gallery, same public SellerCard), swapped to car fields.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DetailColumns, DetailIconSvg, FactGrid, SidebarBox, SidebarRows } from "@/components/detail-layout";
import { ListingContact } from "@/components/listing-contact";
import { ListingPhotoGallery } from "@/components/listing-photo-gallery";
import { PostSections } from "@/components/post-sections";
import { ReportListingButton } from "@/components/report-listing-button";
import { SellerCard } from "@/components/seller-card";
import { TrafficTracker } from "@/components/traffic-tracker";
import { Link } from "@/i18n/navigation";
import { recordListingView } from "@/lib/listing-views";
import { CAR_BODY_TYPE_LABELS, type CarBodyTypeKey } from "@/lib/car-body-types";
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
  const tCard = await getTranslations("CarCard");

  const isSold = listing.status === "rented";
  // Dealer pricing (Charlie, 2026-12-01 — Bavarian Motor Cars' ask): the
  // saving is worked out here, never stored, so it always matches.
  const saving =
    listing.originalPrice != null && listing.originalPrice > listing.priceEurMonth
      ? listing.originalPrice - listing.priceEurMonth
      : null;

  // Chips under the title, as on the card and in Charlie's mockup.
  const chips = [
    ...(listing.lowMileage ? [tCard("lowMileage")] : []),
    ...(listing.usSpec === true ? [tCard("usSpec")] : listing.usSpec === false ? [tCard("euSpec")] : []),
    ...(listing.transmission === "automatic" ? [tCard("automatic")] : listing.transmission === "manual" ? [tCard("manual")] : []),
  ];
  const formatKm = (km: number) => new Intl.NumberFormat("en-US").format(Math.round(km));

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
      <TrafficTracker kind="listing" id={listing.id} />
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      {/* Charlie's mockup layout (2026-12-14): title and boxed facts on
          the left, a contact box on the right (straight after the title
          on a phone), sections below. See src/components/detail-layout.tsx. */}
      <div className="mx-auto max-w-[1120px] px-8">
        <Link href="/cars" className="mb-6 inline-block text-sm text-ink-soft hover:text-ink">
          {t("backToCars")}
        </Link>

        <ListingPhotoGallery
          photos={listing.photos}
          alt={`${listing.year} ${listing.make} ${listing.model}`}
        />

        <DetailColumns
          header={
            <div>
              <h1 className="font-body text-3xl font-semibold text-ink">
                {listing.year} {listing.make} {listing.model}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-ink-soft">
                <DetailIconSvg icon="pin" className="h-4 w-4" />
                {listing.city}
                {listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}
              </p>
              {chips.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {chips.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-[3px] bg-ink px-2 py-0.5 font-body text-[0.64rem] font-semibold uppercase tracking-wider text-paper"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              )}
            </div>
          }
          sidebar={
            <SidebarBox>
              <div className="flex items-start justify-between gap-3">
                <div className="font-body text-3xl font-semibold text-ink">{currencyFormatter.format(listing.priceEurMonth)}</div>
                <span
                  className={`mt-1.5 inline-block rounded-[3px] px-2 py-0.5 font-body text-[0.7rem] font-semibold uppercase tracking-wider ${
                    isSold ? "bg-rust/10 text-rust line-through" : "bg-olive/15 text-olive-deep"
                  }`}
                >
                  {isSold ? t("sold") : t("availableStatus")}
                </span>
              </div>
              {saving != null && (
                <p className="mt-1 font-body text-sm text-ink-soft">
                  <s>{t("originalPrice", { amount: currencyFormatter.format(listing.originalPrice!) })}</s>{" "}
                  <span className="font-semibold text-brass">{t("youSave", { amount: currencyFormatter.format(saving) })}</span>
                </p>
              )}
              {listing.outTheDoorPrice != null && (
                <p className="mt-1 font-body text-sm text-charcoal">
                  {t("outTheDoor", { amount: currencyFormatter.format(listing.outTheDoorPrice) })}
                </p>
              )}
              <SidebarRows
                rows={[
                  [t("factMileage"), listing.mileageKm != null ? formatMileage(listing.mileageKm, true) : null],
                  [t("factYear"), listing.year != null ? String(listing.year) : null],
                  [t("factLocation"), listing.city],
                ]}
              />
              <ListingContact seller={seller} listingUrl={`${SITE_URL}/cars/${listing.id}`} listingTitle={`${listing.year} ${listing.make} ${listing.model}`} />
              {canSeeViewCount && (
                <p className="mt-3 text-center font-body text-xs text-ink-soft">{t("viewCount", { count: listing.viewCount })}</p>
              )}
            </SidebarBox>
          }
        >
          <FactGrid
            facts={[
              ...(listing.year != null ? [{ icon: "calendar" as const, value: String(listing.year), label: t("factYear") }] : []),
              ...(listing.mileageKm != null
                ? [{ icon: "gauge" as const, value: formatMileage(listing.mileageKm), label: t("factMileageKm", { km: formatKm(listing.mileageKm) }) }]
                : []),
              ...(listing.transmission
                ? [{ icon: "gears" as const, value: listing.transmission === "automatic" ? tCard("automatic") : tCard("manual"), label: t("factTransmission") }]
                : []),
              ...(listing.usSpec != null
                ? [{ icon: "globe" as const, value: listing.usSpec ? tCard("usSpec") : tCard("euSpec"), label: t("factSpec") }]
                : []),
              ...(listing.bodyType
                ? [{ icon: "truck" as const, value: CAR_BODY_TYPE_LABELS[listing.bodyType as CarBodyTypeKey] ?? listing.bodyType, label: t("factBodyType") }]
                : []),
              ...(listing.condition
                ? [{ icon: "tag" as const, value: listing.condition === "new" ? t("conditionNew") : t("conditionUsed"), label: t("factCondition") }]
                : []),
            ]}
          />

          {/* "Also advertised at" — a dealer's car listed at several bases
              (Terry, 2026-11-25), as a box of chips: the first four, the
              rest behind "+N more". */}
          {listing.bases && listing.bases.length > 1 && (
            <div className="mt-4 rounded-md border border-canvas-deep bg-paper px-4 py-3">
              <p className="mb-2 font-body text-[0.68rem] uppercase tracking-wider text-ink-soft/75">{t("availableAt")}</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {listing.bases.slice(0, 4).map((base) => (
                  <span key={base} className="rounded-full border border-canvas-deep bg-canvas px-3 py-1 text-sm text-ink-soft">
                    {base}
                  </span>
                ))}
                {listing.bases.length > 4 && (
                  <details className="group">
                    <summary className="cursor-pointer list-none text-sm font-semibold text-ink underline underline-offset-2 group-open:hidden">
                      {t("moreBases", { count: listing.bases.length - 4 })}
                    </summary>
                    <div className="flex flex-wrap gap-1.5">
                      {listing.bases.slice(4).map((base) => (
                        <span key={base} className="rounded-full border border-canvas-deep bg-canvas px-3 py-1 text-sm text-ink-soft">
                          {base}
                        </span>
                      ))}
                    </div>
                  </details>
                )}
              </div>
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
            listingUrl={`${SITE_URL}/cars/${listing.id}`}
            otherListings={otherListings}
          />
        )}

        <ReportListingButton listingId={listing.id} returnPath={`/cars/${listing.id}`} />
        </DetailColumns>
      </div>
    </main>
  );
}
