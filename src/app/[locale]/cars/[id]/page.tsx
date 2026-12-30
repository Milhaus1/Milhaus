// src/app/[locale]/cars/[id]/page.tsx
// Car listing detail page — mirrors src/app/[locale]/listings/[id]/page.tsx
// (same public SellerCard), swapped to car fields. Since 2026-12-30 it has
// its own, livelier look; see the note at the layout below.

import { jsonLdHtml, pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { DetailIconSvg, type DetailIcon } from "@/components/detail-layout";
import { Chips, DetailPage, DetailSection } from "@/components/detail-page";
import { LongCheckList, RichText, textItems } from "@/components/rich-text";
import { TrafficTracker } from "@/components/traffic-tracker";
import { Link } from "@/i18n/navigation";
import { recordListingView } from "@/lib/listing-views";
import { CAR_BODY_TYPE_LABELS, type CarBodyTypeKey } from "@/lib/car-body-types";
import { carHighlights } from "@/lib/car-highlights";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { getActiveQuotePartners, QUOTE_SERVICES } from "@/lib/quote-partners";
import { formatMileage, inUnit } from "@/lib/mileage";
import { getActiveListings, getListingById, getSellerListings, getSellerProfile } from "@/lib/listings";
import { isAdminRole } from "@/lib/roles";
import { similarCars } from "@/lib/similar-listings";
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
  const tSeller = await getTranslations("SellerCard");
  const tPage = await getTranslations("DetailPage");

  const isSold = listing.status === "rented";
  // Dealer pricing (Charlie, 2026-12-01 — Bavarian Motor Cars' ask): the
  // saving is worked out here, never stored, so it always matches.
  const saving =
    listing.originalPrice != null && listing.originalPrice > listing.priceEurMonth
      ? listing.originalPrice - listing.priceEurMonth
      : null;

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

  const [seller, otherListings, allCars, favoriteIds, partners] = await Promise.all([
    getSellerProfile(listing.ownerId),
    getSellerListings(listing.ownerId, listing.id),
    getActiveListings("car"),
    getFavoriteListingIds(user?.id),
    getActiveQuotePartners(),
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

  const name = [listing.year, listing.make, listing.model].filter(Boolean).join(" ");
  // What the seller's title adds ("xDrive40i M Sport"), under the name.
  const trim = listing.title.toLowerCase().startsWith(name.toLowerCase()) ? listing.title.slice(name.length).replace(/^[\s,–-]+/, "").trim() : "";
  const url = `${SITE_URL}/cars/${listing.id}`;
  const price = currencyFormatter.format(listing.priceEurMonth);
  const isComingSoon = listing.goodToKnow?.startsWith("Coming soon:") ?? false; // written by dealerteam-feed.ts
  const labels = [
    ...(isSold ? [t("sold")] : []),
    ...(isComingSoon ? [t("comingSoon")] : []),
    ...(listing.condition === "new" ? [t("conditionNew")] : []),
    ...(listing.lowMileage ? [tCard("lowMileage")] : []),
  ];

  const seen = carHighlights(listing);
  const facts: { icon: DetailIcon; value: string; label: string }[] = [
    ...(listing.mileageKm != null
      ? [{ icon: "gauge" as const, value: formatMileage(listing.mileageKm), label: t("factMileageKm", { km: formatKm(listing.mileageKm) }) }]
      : []),
    ...(seen.power ? [{ icon: "bolt" as const, value: seen.power, label: t("factPower") }] : []),
    ...(seen.fuel ? [{ icon: "fuel" as const, value: t(`fuel_${seen.fuel}`), label: t("factFuel") }] : []),
    ...(seen.rangeMiles ? [{ icon: "bolt" as const, value: t("rangeMiles", { miles: seen.rangeMiles }), label: t("factRange") }] : []),
    ...(seen.zeroToSixty ? [{ icon: "timer" as const, value: t("seconds", { seconds: seen.zeroToSixty }), label: t("factZeroToSixty") }] : []),
    ...(listing.transmission
      ? [{ icon: "gears" as const, value: listing.transmission === "automatic" ? tCard("automatic") : tCard("manual"), label: t("factTransmission") }]
      : []),
    ...(seen.drive ? [{ icon: "wheel" as const, value: t(`drive_${seen.drive}`), label: t("factDrive") }] : []),
    ...(listing.usSpec != null ? [{ icon: "globe" as const, value: listing.usSpec ? tCard("usSpec") : tCard("euSpec"), label: t("factSpec") }] : []),
    ...(listing.bodyType
      ? [{ icon: "car" as const, value: CAR_BODY_TYPE_LABELS[listing.bodyType as CarBodyTypeKey] ?? listing.bodyType, label: t("factBodyType") }]
      : []),
    ...(seen.warrantyYears ? [{ icon: "shield" as const, value: t("warrantyYears", { count: seen.warrantyYears }), label: t("factWarranty") }] : []),
    ...(listing.year != null ? [{ icon: "calendar" as const, value: String(listing.year), label: t("factYear") }] : []),
    ...(listing.condition === "used" ? [{ icon: "tag" as const, value: t("conditionUsed"), label: t("factCondition") }] : []),
  ].slice(0, 9);

  // One feature per line; older cars have everything in the description.
  const features = textItems(listing.featuresText);
  const services = QUOTE_SERVICES.filter((service) => partners.some((partner) => partner.service === service));
  const similar = similarCars(listing, allCars.filter((car) => !otherListings.some((other) => other.id === car.id)));
  const moreCars = otherListings.filter((other) => other.type === "car");
  const sellerName = seller?.displayName ?? null;
  return (
    <main className="flex-1 pb-28 pt-4 sm:pt-6 lg:pb-14">
      <TrafficTracker kind="listing" id={listing.id} />
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(breadcrumbJsonLd)} />
      {/* The look (2026-12-30) is in src/components/detail-page.tsx. */}
      <DetailPage
        listing={listing}
        name={name}
        url={url}
        path={`/cars/${listing.id}`}
        back={{ href: "/cars", label: t("backToCars") }}
        labels={labels}
        subtitle={trim}
        place={[listing.city, listing.distanceToBase].filter(Boolean).join(" · ")}
        price={price}
        shortPrice={price}
        priceNotes={
          <>
            {saving != null && (
              <p className="mt-3 flex flex-wrap items-center gap-2 text-base text-ink-soft">
                <span className="rounded-full bg-brass px-3 py-1 font-semibold text-white">{t("youSave", { amount: currencyFormatter.format(saving) })}</span>
                <s>{t("originalPrice", { amount: currencyFormatter.format(listing.originalPrice!) })}</s>
              </p>
            )}
            {listing.outTheDoorPrice != null && (
              <p className="mt-2 text-base text-charcoal">{t("outTheDoor", { amount: currencyFormatter.format(listing.outTheDoorPrice) })}</p>
            )}
          </>
        }
        isGone={isSold}
        sectionsAfterContact={
          // To a bank or insurer the owner works with (2026-12-30). Only
          // what there's a company for, and only for cars still for sale.
          listing.status === "active" && services.length > 0 ? (
            <div className="mt-4 border-t border-canvas-deep pt-5">
              <h2 className="mb-3 font-display text-[1.15rem] font-bold text-ink">{t("moneyHeading")}</h2>
              <ul className="flex flex-col gap-2.5">
                {services.map((service) => (
                  <li key={service}>
                    <Link
                      href={`/cars/${listing.id}/${service}`}
                      className="group flex min-h-14 items-center gap-3 rounded-2xl bg-canvas px-3 py-2.5 font-semibold text-ink hover:bg-canvas-deep/70"
                    >
                      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-ink text-white">
                        <DetailIconSvg icon={service === "finance" ? "bank" : service === "insurance" ? "shield" : "calculator"} />
                      </span>
                      <span className="flex-1 leading-snug">{t(`service_${service}`)}</span>
                      <span aria-hidden="true" className="pr-1 text-xl text-ink-soft transition-transform group-hover:translate-x-1">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null
        }
        facts={facts}
        seller={seller}
        viewCount={canSeeViewCount ? t("viewCount", { count: listing.viewCount }) : null}
        favoriteIds={favoriteIds}
        rows={[
          { heading: t("similarCars"), listings: similar, link: { href: "/cars", label: t("allCars") } },
          {
            heading: sellerName ? tSeller("moreFromSeller", { name: sellerName }) : tPage("moreFromThisSeller"),
            listings: moreCars,
            link: { href: `/sellers/${listing.ownerId}`, label: tPage("viewAll") },
          },
        ]}
        sections={
          <>
            {listing.description.trim() && (
              <DetailSection heading={t("sectionAbout")}>
                <RichText text={listing.description} moreLabel={tPage("readMore")} lead />
              </DetailSection>
            )}
            {(features.length > 0 || listing.packages.length > 0) && (
              <DetailSection heading={t("sectionFeatures")}>
                {listing.packages.length > 0 && (
                  <div className="mb-5">
                    <Chips items={listing.packages} label={t("packages")} />
                  </div>
                )}
                <LongCheckList items={features} label={tPage("showAllCount", { count: features.length })} />
              </DetailSection>
            )}
            {listing.goodToKnow?.trim() && (
              <DetailSection heading={t("sectionGoodToKnow")}>
                <RichText text={listing.goodToKnow} moreLabel={tPage("readMore")} />
              </DetailSection>
            )}
            {/* A dealer's car listed at several bases (Terry, 2026-11-25). */}
            {listing.bases && listing.bases.length > 1 && (
              <DetailSection heading={t("availableAt")}>
                <Chips items={listing.bases} />
              </DetailSection>
            )}
          </>
        }
      />
    </main>
  );
}
