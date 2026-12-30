// src/app/[locale]/cars/[id]/page.tsx
// Car listing detail page — mirrors src/app/[locale]/listings/[id]/page.tsx
// (same public SellerCard), swapped to car fields. Since 2026-12-30 it has
// its own, livelier look; see the note at the layout below.

import { jsonLdHtml, pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { CarListingCard } from "@/components/car-listing-card";
import { DetailColumns, DetailIconSvg, type DetailIcon } from "@/components/detail-layout";
import { FavoriteButton } from "@/components/favorite-button";
import { ListingContact } from "@/components/listing-contact";
import { MobileContactBar } from "@/components/mobile-contact-bar";
import { NoPhotoPlaceholder } from "@/components/no-photo-placeholder";
import { PhotoShowcase } from "@/components/photo-showcase";
import { ReportListingButton } from "@/components/report-listing-button";
import { CheckList, Folded, RichText } from "@/components/rich-text";
import { SellerCard } from "@/components/seller-card";
import { TrafficTracker } from "@/components/traffic-tracker";
import { Link } from "@/i18n/navigation";
import { recordListingView } from "@/lib/listing-views";
import { CAR_BODY_TYPE_LABELS, type CarBodyTypeKey } from "@/lib/car-body-types";
import { carHighlights } from "@/lib/car-highlights";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { formatMileage, inUnit } from "@/lib/mileage";
import { getActiveListings, getListingById, getSellerListings, getSellerProfile } from "@/lib/listings";
import { isAdminRole } from "@/lib/roles";
import { similarCars } from "@/lib/similar-cars";
import { SITE_URL } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";
import { profileWhatsappLink } from "@/lib/whatsapp";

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

  const [seller, otherListings, allCars, favoriteIds] = await Promise.all([
    getSellerProfile(listing.ownerId),
    getSellerListings(listing.ownerId, listing.id),
    getActiveListings("car"),
    getFavoriteListingIds(user?.id),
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
  const features = (listing.featuresText ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[•●▪◦*·✅✓✔-]|\d+[.)]\s)\s*/, "").trim())
    .filter(Boolean);
  const FEATURES_SHOWN = 14;
  const similar = similarCars(listing, allCars.filter((car) => !otherListings.some((other) => other.id === car.id)));
  const moreCars = otherListings.filter((other) => other.type === "car");
  const sellerName = seller?.displayName ?? null;
  const whatsapp = isSold
    ? null
    : profileWhatsappLink(seller?.contactPhone ?? null, tSeller("whatsappMessage", { title: name, url }), seller?.contactWhatsapp);
  const quickContact = whatsapp
    ? { href: whatsapp, label: "WhatsApp", kind: "whatsapp" }
    : seller?.contactEmail
      ? { href: `mailto:${seller.contactEmail}?subject=${encodeURIComponent(tSeller("emailSubject", { title: name }))}`, label: t("emailShort"), kind: "email" }
      : seller?.contactPhone
        ? { href: `tel:${seller.contactPhone.replace(/[^+\d]/g, "")}`, label: t("callShort"), kind: "phone" }
        : null;
  const card = "rounded-3xl bg-white p-5 shadow-[0_2px_14px_rgba(16,24,66,0.07)] sm:p-7";

  return (
    <main className="flex-1 pb-28 pt-4 sm:pt-6 lg:pb-14">
      <TrafficTracker kind="listing" id={listing.id} />
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(breadcrumbJsonLd)} />
      {/* Rebuilt on 2026-12-30 (the owner's side: "a little boring, needs a
          bit more life"): large photos, the car's strongest facts, text
          that can be skimmed, more cars at the end. The order is still
          Charlie's mockup (2026-12-14): title and facts on the left, a
          contact box on the right that stays in view, straight after the
          title on a phone. */}
      <div className="mx-auto max-w-[1280px] sm:px-8">
        <Link href="/cars" className="mb-2 ml-5 inline-flex min-h-11 items-center font-medium text-ink-soft hover:text-ink sm:ml-0">
          {t("backToCars")}
        </Link>

        <div className="relative">
          {listing.photos.length > 0 ? (
            <PhotoShowcase photos={listing.photos} alt={name} />
          ) : (
            <div className="relative h-64 overflow-hidden sm:rounded-3xl">
              <NoPhotoPlaceholder gradient="linear-gradient(135deg,#D8C9A8,#A9AE83)" label={tCard("noPhotoYet")} />
            </div>
          )}
          {/* The heart, as on the card. Its button places itself top right
              of this small box over the large photo. */}
          <div className="absolute right-2 top-2 h-14 w-14 lg:left-3 lg:right-auto">
            <FavoriteButton listingId={listing.id} isFavorited={favoriteIds.has(listing.id)} />
          </div>
        </div>

        <div className="px-5 sm:px-0">
          <DetailColumns
            header={
              <div>
                {labels.length > 0 && (
                  <ul className="mb-3 flex flex-wrap gap-2">
                    {labels.map((label) => (
                      <li key={label} className="rounded-full bg-ink px-3.5 py-1 text-[0.9rem] font-semibold text-white">
                        {label}
                      </li>
                    ))}
                  </ul>
                )}
                <h1 className="font-display text-[clamp(1.85rem,4.6vw,2.75rem)] font-bold leading-[1.1] tracking-tight text-ink [overflow-wrap:anywhere]">{name}</h1>
                {trim && <p className="mt-1.5 text-lg leading-snug text-ink-soft sm:text-xl">{trim}</p>}
                <p className="mt-2.5 flex items-center gap-1.5 text-base font-medium text-ink">
                  <DetailIconSvg icon="pin" className="h-5 w-5 text-brass" />
                  {listing.city}
                  {listing.distanceToBase ? ` · ${listing.distanceToBase}` : ""}
                </p>
              </div>
            }
            sidebar={
              <div id="contact" className="rounded-3xl bg-white p-5 shadow-[0_8px_30px_rgba(16,24,66,0.12)] sm:p-6">
                <p className="font-display text-[2.3rem] font-bold leading-none tracking-tight text-ink">{price}</p>
                {saving != null && (
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-base text-ink-soft">
                    <span className="rounded-full bg-brass px-3 py-1 font-semibold text-white">{t("youSave", { amount: currencyFormatter.format(saving) })}</span>
                    <s>{t("originalPrice", { amount: currencyFormatter.format(listing.originalPrice!) })}</s>
                  </p>
                )}
                {listing.outTheDoorPrice != null && (
                  <p className="mt-2 text-base text-charcoal">{t("outTheDoor", { amount: currencyFormatter.format(listing.outTheDoorPrice) })}</p>
                )}
                {seller && sellerName && (
                  <Link href={`/sellers/${listing.ownerId}`} className="group mt-5 flex items-center gap-3 border-t border-canvas-deep pt-5">
                    <Avatar name={sellerName} photoUrl={seller.photoUrl} size="md" />
                    <span className="min-w-0">
                      <span className="block font-semibold leading-snug text-ink group-hover:underline">{sellerName}</span>
                      {seller.sellerType && (
                        <span className="block text-[0.95rem] text-ink-soft">{tSeller(seller.sellerType === "private" ? "privateSeller" : "businessSeller")}</span>
                      )}
                    </span>
                  </Link>
                )}
                {/* The shared buttons, larger and round on this page. */}
                <div className="[&_a]:min-h-12 [&_a]:rounded-full [&_a]:text-base [&_a[data-contact=website]]:inline-flex [&_a[data-contact=website]]:items-center [&_a[data-contact=website]]:justify-center">
                  <ListingContact seller={seller} listingUrl={url} listingTitle={name} noWhatsapp={isSold} />
                </div>
                {canSeeViewCount && <p className="mt-3 text-center text-sm text-ink-soft">{t("viewCount", { count: listing.viewCount })}</p>}
              </div>
            }
          >
            {facts.length > 0 && (
              <dl className={`${card} grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3`}>
                {facts.map((fact) => (
                  <div key={fact.label} className="flex min-w-0 flex-col gap-2.5 xl:flex-row xl:items-center xl:gap-3.5">
                    <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-ink text-white">
                      <DetailIconSvg icon={fact.icon} className="h-6 w-6" />
                    </span>
                    <div className="flex min-w-0 flex-col-reverse">
                      <dt className="text-[0.92rem] leading-snug text-ink-soft">{fact.label}</dt>
                      <dd className="text-[1.08rem] font-bold leading-snug text-ink">{fact.value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            )}

            {listing.description.trim() && (
              <section className={`mt-6 ${card}`}>
                <h2 className="mb-4 font-display text-[1.45rem] font-bold tracking-tight text-ink">{t("sectionAbout")}</h2>
                <RichText text={listing.description} moreLabel={t("readMore")} lead />
              </section>
            )}

            {(features.length > 0 || listing.packages.length > 0) && (
              <section className={`mt-6 ${card}`}>
                <h2 className="mb-4 font-display text-[1.45rem] font-bold tracking-tight text-ink">{t("sectionFeatures")}</h2>
                {listing.packages.length > 0 && (
                  <ul aria-label={t("packages")} className="mb-5 flex flex-wrap gap-2">
                    {listing.packages.map((item) => (
                      <li key={item} className="rounded-full bg-canvas-deep/70 px-4 py-1.5 text-base font-medium text-ink">
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
                <Folded
                  label={t("showAllCount", { count: features.length })}
                  more={features.length > FEATURES_SHOWN + 2 ? <CheckList items={features.slice(FEATURES_SHOWN)} /> : null}
                >
                  <CheckList items={features.length > FEATURES_SHOWN + 2 ? features.slice(0, FEATURES_SHOWN) : features} />
                </Folded>
              </section>
            )}

            {listing.goodToKnow?.trim() && (
              <section className={`mt-6 ${card}`}>
                <h2 className="mb-4 font-display text-[1.45rem] font-bold tracking-tight text-ink">{t("sectionGoodToKnow")}</h2>
                <RichText text={listing.goodToKnow} moreLabel={t("readMore")} />
              </section>
            )}

            {/* "Also advertised at": a dealer's car listed at several bases
                (Terry, 2026-11-25). */}
            {listing.bases && listing.bases.length > 1 && (
              <section className={`mt-6 ${card}`}>
                <h2 className="mb-3 font-display text-[1.15rem] font-bold text-ink">{t("availableAt")}</h2>
                <ul className="flex flex-wrap gap-2">
                  {listing.bases.map((base) => (
                    <li key={base} className="rounded-full border border-canvas-deep px-4 py-1.5 text-base text-ink">
                      {base}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {seller && (
              <div className="[&_a[data-contact]]:rounded-full [&>div]:rounded-3xl [&>div]:border-0 [&>div]:bg-white [&>div]:p-5 [&>div]:shadow-[0_2px_14px_rgba(16,24,66,0.07)] sm:[&>div]:p-7">
                <SellerCard seller={seller} ownerId={listing.ownerId} listingTitle={name} listingUrl={url} otherListings={[]} />
              </div>
            )}
            <ReportListingButton listingId={listing.id} returnPath={`/cars/${listing.id}`} />
          </DetailColumns>
        </div>

        {similar.length > 0 && (
          <CarRow heading={t("similarCars")} cars={similar} link={{ href: "/cars", label: t("allCars") }} favoriteIds={favoriteIds} />
        )}
        {moreCars.length > 0 && (
          <CarRow
            heading={sellerName ? tSeller("moreFromSeller", { name: sellerName }) : t("moreFromThisSeller")}
            cars={moreCars}
            link={{ href: `/sellers/${listing.ownerId}`, label: t("viewAll") }}
            favoriteIds={favoriteIds}
          />
        )}
      </div>

      {quickContact && (
        <MobileContactBar watch="contact">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-display text-xl font-bold leading-tight text-ink">{price}</p>
              <p className="truncate text-[0.95rem] text-ink-soft">{name}</p>
            </div>
            <a
              href={quickContact.href}
              data-contact={quickContact.kind}
              {...(quickContact.kind === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className={`flex min-h-12 flex-none items-center rounded-full px-6 font-semibold text-white ${quickContact.kind === "whatsapp" ? "bg-[#0B7A55]" : "bg-brass"}`}
            >
              {quickContact.label}
            </a>
          </div>
        </MobileContactBar>
      )}
    </main>
  );
}

/** A row of cars that swipes sideways on a phone, like the homepage's. */
function CarRow({ heading, cars, link, favoriteIds }: { heading: string; cars: Listing[]; link: { href: string; label: string }; favoriteIds: Set<string> }) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4 px-5 sm:px-0">
        <h2 className="font-display text-[1.45rem] font-bold leading-tight tracking-tight text-ink sm:text-[1.75rem]">{heading}</h2>
        <Link href={link.href} className="flex-none font-semibold text-brass underline-offset-4 hover:underline">
          {link.label}
        </Link>
      </div>
      <div className="flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] *:w-[74vw] *:max-w-[300px] *:flex-none *:snap-start sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:*:w-auto sm:*:max-w-none lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        {cars.map((car) => (
          <CarListingCard
            key={car.id}
            listing={car}
            photoGradient="linear-gradient(135deg,#D8C9A8,#A9AE83)"
            aspectClassName="aspect-[3/2]"
            isFavorited={favoriteIds.has(car.id)}
          />
        ))}
      </div>
    </section>
  );
}
