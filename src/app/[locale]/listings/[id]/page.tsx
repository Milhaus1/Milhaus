// src/app/[locale]/listings/[id]/page.tsx
// Listing detail page (build order step 4). No housing-office stamp or
// "Housing office listing" line any more — Charlie and Terry's meeting
// with the on-base Housing Office (2026-11-04): nothing on the site may
// suggest the Housing Office listed or approved a home.

import { metaDescription, pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DetailColumns, FactGrid, SidebarBox, SidebarRows } from "@/components/detail-layout";
import { ListingContact } from "@/components/listing-contact";
import { ListingPhotoGallery } from "@/components/listing-photo-gallery";
import { PostSections } from "@/components/post-sections";
import { ReportListingButton } from "@/components/report-listing-button";
import { SellerCard } from "@/components/seller-card";
import { TrafficTracker } from "@/components/traffic-tracker";
import { Link } from "@/i18n/navigation";
import { AMENITY_LABELS, type AmenityKey } from "@/lib/amenities";
import { isPriceOnRequest } from "@/lib/home-price";
import { recordListingView } from "@/lib/listing-views";
import { getListingById, getSellerListings, getSellerProfile } from "@/lib/listings";
import { NEARBY_AMENITY_LABELS, type NearbyAmenityKey } from "@/lib/nearby-amenities";
import { isAdminRole } from "@/lib/roles";
import { SITE_URL } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { whatsappLink } from "@/lib/whatsapp";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

type Params = Promise<{ id: string; locale: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing) return { title: "Listing not found", robots: { index: false, follow: false } };

  const priceSuffix = listing.offerType === "sale" ? " · for sale" : listing.offerType === "temporary" ? "/night" : "/mo";
  const price = isPriceOnRequest(listing.priceEurMonth) ? "price on request" : `${currencyFormatter.format(listing.priceEurMonth)}${priceSuffix}`;
  const title = `${listing.city} · ${price}`;
  const description = listing.description || `${listing.bedrooms}-bedroom home in ${listing.city}.`;
  return {
    ...pageMetadata({
      locale: await getLocale(),
      path: `/listings/${listing.id}`,
      title,
      description: metaDescription(description),
      images: listing.photos.slice(0, 1),
    }),
    // Pending/rented/archived listings resolve here but shouldn't be
    // indexed — only what's genuinely available belongs in search results.
    robots: listing.status === "active" ? { index: true, follow: true } : { index: false, follow: false },
  };
}


export default async function ListingDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing) notFound();

  const t = await getTranslations("ListingDetail");
  const tEnergy = await getTranslations("EnergyCertificate");
  const locale = await getLocale();
  const dateFormatter = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", year: "numeric" });
  const shortDateFormatter = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" });

  const isRented = listing.status === "rented";
  const isForSale = listing.offerType === "sale";
  // Temporary living (2026-11-25): per night, with guests and minimum stay.
  const isTemporary = listing.offerType === "temporary";
  const homesPath = isForSale ? "/listings?for=sale" : isTemporary ? "/listings?for=temporary" : "/listings";
  // The chat opens with a line saying which home it's about. Not offered
  // once the home is rented or sold.
  const whatsappHref = isRented
    ? null
    : whatsappLink(listing.whatsappNumber, t("whatsappMessage", { title: listing.title, url: `${SITE_URL}/listings/${listing.id}` }));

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

  // Public — no sign-in wall, per Charlie's call (see SellerCard). Comes
  // back null only if the owner has no active listing (the RLS policy's
  // condition), which can't actually happen for the listing we're looking
  // at right here, but the type stays nullable since getSellerProfile is
  // shared with the standalone /sellers/[id] page.
  const [seller, otherListings] = await Promise.all([
    getSellerProfile(listing.ownerId),
    getSellerListings(listing.ownerId, listing.id),
  ]);

  // Structured data — helps both traditional search (rich results) and
  // AI answer engines (ChatGPT/Perplexity/Google AI Overviews lean on
  // schema.org markup to extract facts like price and availability
  // reliably, rather than parsing prose). Deliberately not translated —
  // schema.org values are for machine consumption, and mixing languages
  // here would only complicate parsing.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: listing.title,
    description: listing.description || undefined,
    url: `${SITE_URL}/listings/${listing.id}`,
    datePosted: listing.createdAt,
    image: listing.photos.length > 0 ? listing.photos : undefined,
    numberOfBedrooms: listing.bedrooms,
    numberOfBathroomsTotal: listing.bathrooms,
    floorSize: listing.sizeSqm
      ? { "@type": "QuantitativeValue", value: listing.sizeSqm, unitCode: "MTK" }
      : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: listing.address,
      addressLocality: listing.city,
      addressCountry: "DE",
    },
    // No offer for a home without a real price: €1 in the data would show
    // up as the rent in search results.
    offers: isPriceOnRequest(listing.priceEurMonth) ? undefined : {
      "@type": "Offer",
      // Rent is per month — said in the data too, or €870 reads as a
      // purchase price to search engines and AI answers.
      businessFunction: isForSale ? "http://purl.org/goodrelations/v1#Sell" : "http://purl.org/goodrelations/v1#LeaseOut",
      price: listing.priceEurMonth,
      priceCurrency: "EUR",
      ...(isForSale
        ? {}
        : {
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              price: listing.priceEurMonth,
              priceCurrency: "EUR",
              unitCode: isTemporary ? "DAY" : "MON",
              unitText: isTemporary ? "night" : "month",
            },
          }),
      availability: isRented ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Milhaus", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: isForSale ? "Homes for sale" : isTemporary ? "Temporary living" : "Homes",
        item: `${SITE_URL}${homesPath}`,
      },
      { "@type": "ListItem", position: 3, name: listing.title, item: `${SITE_URL}/listings/${listing.id}` },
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
        <Link href={homesPath} className="mb-6 inline-block text-sm text-ink-soft hover:text-ink">
          {t("backToListings")}
        </Link>

        <ListingPhotoGallery
          photos={listing.photos}
          alt={`${listing.bedrooms}-bedroom home in ${listing.city}`}
        />

        <DetailColumns
          header={
            <div>
              <h1 className="font-body text-3xl font-semibold text-ink">
                {listing.city}
                {listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}
              </h1>
              <p className="mt-1 text-ink-soft">{listing.address}</p>
              {!isForSale && listing.availableTo && listing.availableTo !== "everyone" && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-[3px] bg-ink px-2.5 py-1 font-body text-[0.72rem] font-semibold uppercase tracking-wider text-paper">
                  <span className="opacity-70">{t("availableToLabel")}:</span>
                  {listing.availableTo === "military_only" ? t("availableToMilitaryOnly") : t("availableToMilitaryAndExpats")}
                </p>
              )}
            </div>
          }
          sidebar={
            <SidebarBox>
              <div className="flex items-start justify-between gap-3">
                <div className="font-body text-3xl font-semibold text-ink">
                  {isPriceOnRequest(listing.priceEurMonth) ? (
                    <span className="text-2xl">{t("priceOnRequest")}</span>
                  ) : (
                    <>
                      {currencyFormatter.format(listing.priceEurMonth)}
                      {!isForSale && (
                        <span className="text-base font-normal text-ink-soft"> {isTemporary ? t("perNight") : "/ mo"}</span>
                      )}
                    </>
                  )}
                </div>
                <span
                  className={`mt-1.5 inline-block rounded-[3px] px-2 py-0.5 font-body text-[0.7rem] font-semibold uppercase tracking-wider ${
                    isRented ? "bg-rust/10 text-rust line-through" : "bg-olive/15 text-olive-deep"
                  }`}
                >
                  {isRented ? (isForSale ? t("sold") : t("rented")) : isForSale ? t("forSale") : t("availableStatus")}
                </span>
              </div>
              <SidebarRows
                rows={[
                  [t("factAvailableFrom"), listing.availableFrom ? dateFormatter.format(new Date(listing.availableFrom)) : null],
                  [
                    t("factSize"),
                    [
                      listing.sizeSqm != null ? `${listing.sizeSqm} m²` : null,
                      `${listing.bedrooms} ${t("bed")}`,
                      `${listing.bathrooms} ${t("bath")}`,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  ],
                  ...(isTemporary && listing.maxGuests != null ? [[t("factGuests"), String(listing.maxGuests)] as [string, string]] : []),
                ]}
              />
              {/* WhatsApp and the lister's own page for this home (Charlie's
                  email, 2026-12-14), plus Email / Call from their profile. */}
              <ListingContact
                seller={seller}
                listingUrl={`${SITE_URL}/listings/${listing.id}`}
                listingTitle={listing.title}
                whatsappHref={whatsappHref}
                whatsappLabel={t("whatsappButton")}
                noWhatsapp={isRented}
                externalUrl={listing.externalUrl}
                externalLabel={t("externalUrlButton")}
              />
              {canSeeViewCount && (
                <p className="mt-3 text-center font-body text-xs text-ink-soft">{t("viewCount", { count: listing.viewCount })}</p>
              )}
            </SidebarBox>
          }
        >
          <FactGrid
            wide={5}
            facts={[
              { icon: "bed", value: String(listing.bedrooms), label: t("factBedrooms") },
              { icon: "bath", value: String(listing.bathrooms), label: t("factBathrooms") },
              ...(listing.sizeSqm != null
                ? [{ icon: "size" as const, value: `${listing.sizeSqm} m²`, label: t("factSqft", { sqft: Math.round(listing.sizeSqm * 10.7639).toLocaleString("en-US") }) }]
                : []),
              ...(isTemporary && listing.maxGuests != null ? [{ icon: "guests" as const, value: String(listing.maxGuests), label: t("factGuests") }] : []),
              ...(isTemporary && listing.minNights != null ? [{ icon: "moon" as const, value: String(listing.minNights), label: t("factMinNights") }] : []),
              ...(listing.parkingSpaces != null ? [{ icon: "parking" as const, value: String(listing.parkingSpaces), label: t("factParking") }] : []),
              ...(listing.availableFrom
                ? [{ icon: "calendar" as const, value: shortDateFormatter.format(new Date(listing.availableFrom)), label: t("factAvailableFrom") }]
                : []),
            ]}
          />

          {(listing.internetType || listing.heatType || listing.stoveType) && (
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
            {listing.internetType && (
              <span>
                {t("internet")}: {t(`internetType.${listing.internetType}`)}
                {listing.internetSpeedMbps != null ? ` · ${listing.internetSpeedMbps} Mbps` : ""}
              </span>
            )}
            {listing.heatType && (
              <span>
                {t("heat")}: {t(`heatType.${listing.heatType}`)}
              </span>
            )}
            {listing.stoveType && (
              <span>
                {t("stove")}: {t(`stoveType.${listing.stoveType}`)}
              </span>
            )}
          </div>
        )}

        {/* § 87 GEG energy certificate details (2026-11-09 legal pass,
            see src/components/energy-certificate-fields.tsx). */}
        {listing.energyCertificateType && (
          <div className="mt-4 rounded-md border border-canvas-deep bg-paper px-4 py-3 text-sm text-charcoal">
            <p className="mb-1 font-body text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
              {tEnergy("heading")}
            </p>
            {listing.energyCertificateType === "exempt" ? (
              <p>{tEnergy("typeExempt")}</p>
            ) : (
              <p className="flex flex-wrap gap-x-5 gap-y-1">
                <span>
                  {listing.energyCertificateType === "demand" ? tEnergy("typeDemand") : tEnergy("typeConsumption")}
                </span>
                {listing.energyValueKwh != null && (
                  <span>
                    {listing.energyCertificateType === "demand" ? tEnergy("demandShort") : tEnergy("consumptionShort")}:{" "}
                    {listing.energyValueKwh} kWh/(m²·a)
                  </span>
                )}
                {listing.energyClass && (
                  <span>
                    {tEnergy("classShort")}: <strong>{listing.energyClass}</strong>
                  </span>
                )}
                {listing.energySource && (
                  <span>
                    {tEnergy("sourceShort")}: {tEnergy(`sources.${listing.energySource}`)}
                  </span>
                )}
                {listing.yearBuilt != null && (
                  <span>
                    {tEnergy("yearBuiltShort")}: {listing.yearBuilt}
                  </span>
                )}
              </p>
            )}
          </div>
        )}

        {/* About the home / Location / Good to know (Charlie's layout
            email, 2026-12-14). Older homes have everything in the first. */}
        <PostSections
          showAllLabel={t("showAll")}
          sections={[
            { icon: "home", heading: t("sectionAbout"), text: listing.description },
            { icon: "pin", heading: t("sectionLocation"), text: listing.locationDetails },
            { icon: "info", heading: t("sectionGoodToKnow"), text: listing.goodToKnow },
          ]}
        />

        {listing.amenities.length > 0 && (
          <div className="mt-6">
            <p className="mb-2 font-body text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
              {t("featuresHeading")}
            </p>
            <div className="flex flex-wrap gap-2">
              {listing.amenities.filter((key) => !(isForSale && key === "pet_friendly")).map((key) => (
                <span
                  key={key}
                  className="rounded-full border border-canvas-deep bg-canvas px-3 py-1 text-sm text-ink-soft"
                >
                  {AMENITY_LABELS[key as AmenityKey] ?? key}
                </span>
              ))}
            </div>
          </div>
        )}

        {listing.nearbyAmenities.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 font-body text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
              {t("nearbyHeading")}
            </p>
            <div className="flex flex-wrap gap-2">
              {listing.nearbyAmenities.map((key) => (
                <span
                  key={key}
                  className="rounded-full border border-olive/40 bg-olive/10 px-3 py-1 text-sm text-olive-deep"
                >
                  {NEARBY_AMENITY_LABELS[key as NearbyAmenityKey] ?? key}
                </span>
              ))}
            </div>
          </div>
        )}

        {seller && (
          <SellerCard
            seller={seller}
            ownerId={listing.ownerId}
            listingTitle={listing.title}
            listingUrl={`${SITE_URL}/listings/${listing.id}`}
            otherListings={otherListings}
          />
        )}

        <ReportListingButton listingId={listing.id} returnPath={`/listings/${listing.id}`} />
        </DetailColumns>
      </div>
    </main>
  );
}
