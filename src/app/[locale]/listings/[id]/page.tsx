// src/app/[locale]/listings/[id]/page.tsx
// Listing detail page (build order step 4). No housing-office stamp or
// "Housing office listing" line any more — Charlie and Terry's meeting
// with the on-base Housing Office (2026-11-04): nothing on the site may
// suggest the Housing Office listed or approved a home.

import { jsonLdHtml, metaDescription, pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Chips, DetailPage, DetailSection, type IconFact } from "@/components/detail-page";
import { LongCheckList, RichText } from "@/components/rich-text";
import { PlaceMap } from "@/components/place-map";
import { TrafficTracker } from "@/components/traffic-tracker";
import { AMENITY_LABELS, type AmenityKey } from "@/lib/amenities";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { addressLine, addressPrecision } from "@/lib/home-address";
import { isPriceOnRequest } from "@/lib/home-price";
import { recordListingView } from "@/lib/listing-views";
import { getActiveListings, getListingById, getSellerListings, getSellerProfile } from "@/lib/listings";
import { NEARBY_AMENITY_LABELS, type NearbyAmenityKey } from "@/lib/nearby-amenities";
import { isAdminRole } from "@/lib/roles";
import { similarHomes } from "@/lib/similar-listings";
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
  const tPage = await getTranslations("DetailPage");
  const tMap = await getTranslations("EventDetailPage");
  const tSeller = await getTranslations("SellerCard");
  const locale = await getLocale();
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
  const [seller, otherListings, allHomes, favoriteIds] = await Promise.all([
    getSellerProfile(listing.ownerId),
    getSellerListings(listing.ownerId, listing.id),
    getActiveListings("rental"),
    getFavoriteListingIds(user?.id),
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
      streetAddress: listing.address ?? undefined,
      postalCode: listing.postalCode ?? undefined,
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

  const onRequest = isPriceOnRequest(listing.priceEurMonth);
  const amount = currencyFormatter.format(listing.priceEurMonth);
  const per = isForSale ? "" : isTemporary ? ` ${t("perNight")}` : " / mo";
  const labels = [
    isRented ? (isForSale ? t("sold") : t("rented")) : isForSale ? t("forSale") : isTemporary ? t("shortStay") : t("forRent"),
    ...(!isForSale && listing.availableTo && listing.availableTo !== "everyone"
      ? [listing.availableTo === "military_only" ? t("availableToMilitaryOnly") : t("availableToMilitaryAndExpats")]
      : []),
  ];
  const facts: IconFact[] = [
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
    ...(listing.internetType
      ? [
          {
            icon: "wifi" as const,
            value: `${t(`internetType.${listing.internetType}`)}${listing.internetSpeedMbps != null ? ` · ${listing.internetSpeedMbps} Mbps` : ""}`,
            label: t("internet"),
          },
        ]
      : []),
    ...(listing.heatType ? [{ icon: "flame" as const, value: t(`heatType.${listing.heatType}`), label: t("heat") }] : []),
    ...(listing.stoveType ? [{ icon: "stove" as const, value: t(`stoveType.${listing.stoveType}`), label: t("stove") }] : []),
  ];
  const features = listing.amenities
    // Never for a home for sale: anyone may bring a pet to their own house.
    .filter((key) => !(isForSale && key === "pet_friendly"))
    .map((key) => AMENITY_LABELS[key as AmenityKey] ?? key);
  const nearby = listing.nearbyAmenities.map((key) => NEARBY_AMENITY_LABELS[key as NearbyAmenityKey] ?? key);
  const home = { street: listing.address, postalCode: listing.postalCode, city: listing.city };
  const precision = addressPrecision(home);
  const locationText = Boolean(listing.locationDetails?.trim() || nearby.length > 0);
  const similar = similarHomes(listing, allHomes.filter((home) => !otherListings.some((other) => other.id === home.id)));

  return (
    <main className="flex-1 pb-28 pt-4 sm:pt-6 lg:pb-14">
      <TrafficTracker kind="listing" id={listing.id} />
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(breadcrumbJsonLd)} />
      {/* The look (2026-12-30) is in src/components/detail-page.tsx. */}
      <DetailPage
        listing={listing}
        name={[listing.city, listing.distanceToBase].filter(Boolean).join(" · ")}
        photoAlt={`${listing.bedrooms}-bedroom home in ${listing.city}`}
        url={`${SITE_URL}/listings/${listing.id}`}
        path={`/listings/${listing.id}`}
        back={{ href: homesPath, label: t("backToListings") }}
        labels={labels}
        place={addressLine(home)}
        price={
          onRequest ? (
            <span className="text-[1.75rem]">{t("priceOnRequest")}</span>
          ) : (
            <>
              {amount}
              {per && <span className="text-lg font-medium tracking-normal text-ink-soft">{per}</span>}
            </>
          )
        }
        shortPrice={onRequest ? t("priceOnRequest") : `${amount}${per}`}
        isGone={isRented}
        facts={facts}
        seller={seller}
        // WhatsApp and the lister's own page for this home (Charlie's
        // email, 2026-12-14), plus Email / Call from their profile.
        whatsappHref={whatsappHref}
        whatsappLabel={t("whatsappButton")}
        externalUrl={listing.externalUrl}
        externalLabel={t("externalUrlButton")}
        viewCount={canSeeViewCount ? t("viewCount", { count: listing.viewCount }) : null}
        favoriteIds={favoriteIds}
        rows={[
          { heading: t("similarHomes"), listings: similar, link: { href: homesPath, label: t("allHomes") } },
          {
            heading: seller?.displayName ? tSeller("moreFromSeller", { name: seller.displayName }) : tPage("moreFromThisSeller"),
            listings: otherListings,
            link: { href: `/sellers/${listing.ownerId}`, label: tPage("viewAll") },
          },
        ]}
        sections={
          <>
            {listing.description.trim() && (
              <DetailSection heading={t("sectionAbout")}>
                <RichText text={listing.description} moreLabel={tPage("readMore")} />
              </DetailSection>
            )}
            {features.length > 0 && (
              <DetailSection heading={t("featuresHeading")}>
                <LongCheckList items={features} label={tPage("showAllCount", { count: features.length })} />
              </DetailSection>
            )}
            {/* The map fills the space on the right (the owner's side,
                2026-12-31). As exact as what the lister gave: the house,
                the street, or the whole area. */}
            <DetailSection heading={t("sectionLocation")}>
              <div className={locationText ? "grid gap-6 md:grid-cols-2" : ""}>
                {locationText && (
                  <div className="min-w-0">
                    {listing.locationDetails?.trim() && <RichText text={listing.locationDetails} moreLabel={tPage("readMore")} />}
                    {nearby.length > 0 && (
                      <div className={listing.locationDetails?.trim() ? "mt-5" : ""}>
                        <h3 className="mb-3 font-display text-[1.05rem] font-bold text-ink">{t("nearbyHeading")}</h3>
                        <Chips items={nearby} />
                      </div>
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <PlaceMap
                    place={`${addressLine(home)}, Germany`}
                    zoom={precision === "house" ? 16 : precision === "street" ? 15 : undefined}
                    language={locale}
                    labels={{ title: tMap("mapTitle", { place: addressLine(home) }), show: tMap("showMap"), note: tMap("mapNote") }}
                    className="h-64 md:h-72"
                  />
                  {precision === "area" && <p className="mt-2 text-sm text-ink-soft">{t("onlyArea")}</p>}
                </div>
              </div>
            </DetailSection>
            {listing.goodToKnow?.trim() && (
              <DetailSection heading={t("sectionGoodToKnow")}>
                <RichText text={listing.goodToKnow} moreLabel={tPage("readMore")} />
              </DetailSection>
            )}
            {/* § 87 GEG energy certificate details (2026-11-09 legal pass,
                see src/components/energy-certificate-fields.tsx). */}
            {listing.energyCertificateType && (
              <DetailSection heading={tEnergy("heading")}>
                {listing.energyCertificateType === "exempt" ? (
                  <p className="text-base text-charcoal">{tEnergy("typeExempt")}</p>
                ) : (
                  <p className="flex flex-wrap gap-x-6 gap-y-1.5 text-base text-charcoal">
                    <span>{listing.energyCertificateType === "demand" ? tEnergy("typeDemand") : tEnergy("typeConsumption")}</span>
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
              </DetailSection>
            )}
          </>
        }
      />
    </main>
  );
}
