// src/app/[locale]/page.tsx
// Landing + browse page — ported from
// /design-reference/milhaus-landing-mockup.html. Combines the marketing
// hero with the live listings grid, matching the mockup's single-page
// structure. Listing data is read live from Supabase.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { BusinessTile } from "@/components/business-tile";
import { CarListingCard } from "@/components/car-listing-card";
import { CategoryLinks } from "@/components/category-links";
import { HomeRow } from "@/components/home-row";
import { MyBasePicker } from "@/components/my-base-picker";
import { PlaceholderCard, placeholderSpots } from "@/components/placeholder-card";
import { ProductListingCard } from "@/components/product-listing-card";
import { HeroSearchAlert } from "@/components/hero-search-alert";
import { ListingCard } from "@/components/listing-card";
import { SpecialOfferCard } from "@/components/special-offer-card";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { getPathname, Link } from "@/i18n/navigation";
import { getActiveAdSlots } from "@/lib/ad-slots-queries";
import { BASE_NAMES } from "@/lib/bases";
import { getFeaturedBusinesses } from "@/lib/businesses-queries";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { getFeaturedListings } from "@/lib/listings";
import { getMyBase, nearFirst } from "@/lib/my-base";
import { firstPhotoIndices } from "@/lib/priority-indices";
import { SITE_URL } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

// The layout's own generateMetadata already supplies the homepage's
// title/description/openGraph/twitter (its default IS the homepage's
// content — see messages/*.json's "Metadata" namespace), so this only
// adds what the layout doesn't: a canonical URL. Next.js metadata
// objects aren't deep-merged, so `languages` has to be repeated here too
// or overriding `alternates` would silently drop the hreflang setup the
// layout already sets up for /de.
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "Metadata" });
  // No `title` — the homepage uses the layout's default title as is.
  return pageMetadata({ locale, path: "", description: t("description"), shareTitle: t("title") });
}

// How many cards each homepage row shows. Was 3; Terry asked for 4 per
// row on 2026-11-10 ("probably temporary") — change this one number to
// go back. The grids go 1 → 2 (2×2) → 4 wide; 3 columns is skipped so a
// row of 4 never leaves one card alone on a second line.
const CARDS_PER_ROW = 4;

// Same fallback-when-no-photo treatment as ListingsGrid/CarsGrid, just a
// local copy (cycled with %, so it doesn't need one per card).
const RENTAL_PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#D8C9A8,#A9AE83)",
  "linear-gradient(135deg,#C3B79D,#8C9873)",
  "linear-gradient(135deg,#CBBBA0,#8E7C63)",
];
const ITEM_PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#D8C9A8,#A9AE83)",
  "linear-gradient(135deg,#C3B79D,#8C9873)",
  "linear-gradient(135deg,#CBBBA0,#8E7C67)",
];
const CAR_PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#B9C4D0,#5C6B7A)",
  "linear-gradient(135deg,#C7B8A0,#3E4A57)",
  "linear-gradient(135deg,#A9B4A0,#2C4053)",
];
// One photo shape for every card on the page.
const FEATURED_CARD_ASPECT = "aspect-[3/2]";

type SearchParams = Promise<{ searchFailed?: string }>;

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("HomePage");
  const { searchFailed } = await searchParams;
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // With "my base" picked (my-base.ts), look further than the first few so
  // there's something near it to put first.
  const myBase = await getMyBase();
  const pool = (count: number) => (myBase ? 100 : count);
  const row = <T extends Parameters<typeof nearFirst>[0][number]>(items: T[], count: number) => nearFirst(items, myBase).slice(0, count);
  const [rentPool, salePool, temporaryPool, carPool, itemPool, featuredBusinesses, specialOffers, favoriteIds] = await Promise.all([
    getFeaturedListings("rental", pool(CARDS_PER_ROW), "rent"),
    getFeaturedListings("rental", pool(1), "sale"),
    getFeaturedListings("rental", pool(CARDS_PER_ROW), "temporary"),
    getFeaturedListings("car", pool(CARDS_PER_ROW)),
    getFeaturedListings("product", pool(CARDS_PER_ROW)),
    getFeaturedBusinesses(CARDS_PER_ROW),
    getActiveAdSlots("special_offers"),
    getFavoriteListingIds(user?.id),
  ]);
  const homesForRent = row(rentPool, CARDS_PER_ROW);
  const homesForSale = row(salePool, 1);
  const temporaryHomes = row(temporaryPool, CARDS_PER_ROW);
  const featuredCars = row(carPool, CARDS_PER_ROW);
  const featuredItems = row(itemPool, CARDS_PER_ROW);

  // Featured Homes: one for sale and the rest for rent (Charlie,
  // 2026-11-04: two for rent and one for sale when the row was 3 wide;
  // with 4 per row it's three for rent and one for sale), topped up from
  // whichever kind there's more of so the row stays full while one side
  // is thin.
  const featuredRentals = [
    ...homesForRent.slice(0, CARDS_PER_ROW - Math.min(homesForSale.length, 1)),
    ...homesForSale,
  ].slice(0, CARDS_PER_ROW);

  // Which cards are above the fold and should load first.
  const rentalPriorityIndices = firstPhotoIndices(featuredRentals, (listing) => listing.photos.length > 0, CARDS_PER_ROW);
  const temporaryPriorityIndices = firstPhotoIndices(temporaryHomes, (listing) => listing.photos.length > 0, CARDS_PER_ROW);
  const carPriorityIndices = firstPhotoIndices(featuredCars, (listing) => listing.photos.length > 0, CARDS_PER_ROW);
  const itemPriorityIndices = firstPhotoIndices(featuredItems, (listing) => listing.photos.length > 0, CARDS_PER_ROW);

  const howSteps = [
    { num: "01", heading: t("how1Heading"), body: t("how1Body") },
    { num: "02", heading: t("how2Heading"), body: t("how2Body") },
    { num: "03", heading: t("how3Heading"), body: t("how3Body") },
  ];

  const heroImageUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listing-photos/_site/hero-home-2026-10-31.jpg`;
  const searchAction = getPathname({ href: "/search", locale });

  // Organization + WebSite structured data — the entity schema Google/AI
  // answer engines use to understand "who is Milhaus" as a brand, plus a
  // SearchAction so Google can (at its own discretion) show a sitelinks
  // search box pointed at this site's own real search endpoint.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "Milhaus",
        url: SITE_URL,
        logo: `${SITE_URL}/brand/milhaus-logo-full-color-horizontal.png`,
        description: `${t("subheadCategories")} — ${t("subheadAudience")}`,
      },
      {
        "@type": "WebSite",
        name: "Milhaus",
        url: SITE_URL,
        potentialAction: {
          "@type": "SearchAction",
          target: `${SITE_URL}/search?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <main className="flex-1">
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ---------- PHOTO HERO + SEARCH ---------- */}
      {/* The new look the owner's side chose on 2026-12-29: one headline,
          one line of text and a big search box over the photo, then the six
          sections as buttons. One search box across all categories; it goes
          to /search, which looks everywhere unless a category is picked.
          The photo has to be seen (the owner's side, 2026-12-29: a dark
          layer over all of it and the search box in its middle left
          nothing to look at). So text and search sit at the top, over the
          sky, where only the sky is darkened, and the house, flag and city
          below stay clear. The picture ends just above "Germany Feels
          Like Home", which is written into its bottom right corner: the
          photo box always has the photo's own shape or is taller, and is
          pushed 22% of its height below the section's edge, so exactly
          that part is cut off at every width. When there's too much
          photo, sky is cut off at the top. On phones and tablets it's a
          strip at the bottom that fades into the navy above it, starting
          from the house and flag. The category buttons overlap it by half
          their height (category-links.tsx). */}
      <section className="relative overflow-hidden bg-ink lg:min-h-[min(33vw,520px)]">
        <div className="absolute inset-x-0 bottom-0 aspect-[1584/672] min-h-[300px] translate-y-[22%] sm:min-h-[360px] lg:min-h-[128.3%]">
          <Image src={heroImageUrl} alt="" fill sizes="(min-width: 1024px) 100vw, 850px" className="object-cover object-left-bottom brightness-[1.15] lg:object-bottom lg:brightness-125" priority />
          <div className="absolute inset-x-0 -top-0.5 bottom-0 bg-gradient-to-b from-ink from-1% via-ink/25 via-30% to-transparent to-50% lg:hidden" />
        </div>
        <div className="absolute inset-0 hidden bg-gradient-to-b from-ink/75 via-ink/35 via-45% to-transparent to-80% lg:block" />
        <div className="relative mx-auto max-w-[1120px] px-5 pb-[175px] pt-8 sm:px-8 sm:pb-[220px] sm:pt-12 lg:pb-32 lg:pt-[clamp(1.75rem,3vw,3rem)] lg:text-center">
          <h1 className="font-display text-[clamp(1.95rem,8.4vw,2.6rem)] font-bold leading-[1.12] tracking-tight text-white [text-wrap:balance] lg:text-[3.1rem]">
            {t("headlineLine1")} {t("headlineLine2")}
          </h1>
          <p className="mb-6 mt-3 text-base font-medium text-white sm:text-lg lg:mb-9 lg:mt-4 lg:text-xl">{t("subheadAudience")}</p>

          {/* search/page.tsx redirects here with ?searchFailed=<query>
              when nothing matched in any category. */}
          {searchFailed && <HeroSearchAlert message={t("heroSearchNoResults", { query: searchFailed })} />}

          {/* A phone shows the text field and a search button only, so the
              page starts with one simple choice; the two lists join from
              640px. Location is a fixed list, not free text: the site only
              knows the bases. */}
          <form
            action={searchAction}
            className="mx-auto flex max-w-[920px] items-center gap-1 rounded-[1.25rem] bg-white p-1.5 text-left shadow-[0_18px_48px_rgba(8,12,36,0.32)] sm:p-2.5"
          >
            <input
              type="search"
              name="q"
              defaultValue={searchFailed ?? ""}
              placeholder={t("heroSearchPlaceholder")}
              aria-label={t("heroSearchPlaceholder")}
              className="h-12 min-w-0 flex-1 rounded-xl bg-transparent px-3 text-base font-medium text-ink placeholder:text-ink-soft/80 focus:outline-2 focus:outline-ink sm:h-14 sm:px-4 sm:text-[1.05rem]"
            />
            <select
              name="category"
              defaultValue=""
              aria-label={t("heroAllCategories")}
              className="hidden h-14 w-44 flex-none rounded-xl bg-transparent px-3 font-medium text-ink focus:outline-2 focus:outline-ink md:block"
            >
              <option value="">{t("heroAllCategories")}</option>
              <option value="rental">{t("heroCategoryHomesForRent")}</option>
              <option value="rental_sale">{t("heroCategoryHomesForSale")}</option>
              <option value="rental_temporary">{t("heroCategoryTemporary")}</option>
              <option value="car">{t("heroCategoryCars")}</option>
              <option value="product">{t("heroCategoryItems")}</option>
              <option value="service">{t("heroCategoryServices")}</option>
            </select>
            <select
              name="base"
              defaultValue=""
              aria-label={t("heroLocationPlaceholder")}
              className="hidden h-14 w-40 flex-none rounded-xl bg-transparent px-3 font-medium text-ink focus:outline-2 focus:outline-ink md:block"
            >
              <option value="">{t("heroLocationPlaceholder")}</option>
              {BASE_NAMES.map((base) => (
                <option key={base} value={base}>
                  {base}
                </option>
              ))}
            </select>
            <button
              type="submit"
              aria-label={t("searchButton")}
              className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-brass text-[1.05rem] font-semibold text-white transition-colors hover:bg-brass-deep sm:h-14 sm:w-auto sm:px-8"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-5 w-5 sm:hidden" aria-hidden="true">
                <path d="M11 4a7 7 0 1 0 .01 0M16.2 16.2 21 21" />
              </svg>
              <span className="hidden sm:inline">{t("searchButton")}</span>
            </button>
          </form>
        </div>
      </section>

      <CategoryLinks />

      {/* One site-wide scrolling banner, below the hero (Charlie's call). */}
      <div className="mt-5">
        <SponsorBannerCarousel />
      </div>

      <div className="mx-auto mt-5 max-w-[1600px] px-5 sm:px-8">
        <MyBasePicker base={myBase} />
      </div>

      {/* ---------- THE ROWS ---------- */}
      {/* Every row always shows; spots that real posts don't fill get an
          invitation ("Your home could be here", placeholder-card.tsx —
          Terry, 2026-11-14), never demo listings. All on the same cream
          background since 2026-12-29: the cream / beige stripes made the
          page look busier. */}
      <HomeRow heading={t("featuredHomesHeading")} viewAll={{ href: "/listings", label: t("featuredHomesViewAll") }}>
        {featuredRentals.map((listing, index) => (
          <ListingCard key={listing.id} listing={listing} photoGradient={RENTAL_PHOTO_GRADIENTS[index % RENTAL_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={favoriteIds.has(listing.id)} priority={rentalPriorityIndices.has(index)} />
        ))}
        {placeholderSpots(featuredRentals.length, CARDS_PER_ROW).map((spot, index) => (
          <PlaceholderCard key={`empty-${index}`} kind="home" href="/post" heading={t("placeholderHomeHeading")} body={t("placeholderHomeBody")} cta={t("placeholderHomeCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
        ))}
      </HomeRow>

      {/* Its own row (Charlie's email, 2026-12-14). Never labelled "TLA
          approved" — CLAUDE.md rule 1. */}
      <HomeRow heading={t("featuredTemporaryHeading")} viewAll={{ href: "/listings?for=temporary", label: t("featuredTemporaryViewAll") }}>
        {temporaryHomes.map((listing, index) => (
          <ListingCard key={listing.id} listing={listing} photoGradient={RENTAL_PHOTO_GRADIENTS[index % RENTAL_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={favoriteIds.has(listing.id)} priority={temporaryPriorityIndices.has(index)} />
        ))}
        {placeholderSpots(temporaryHomes.length, CARDS_PER_ROW).map((spot, index) => (
          <PlaceholderCard key={`empty-${index}`} kind="home" href="/post?for=temporary" heading={t("placeholderTemporaryHeading")} body={t("placeholderTemporaryBody")} cta={t("placeholderTemporaryCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
        ))}
      </HomeRow>

      <HomeRow heading={t("featuredCarsHeading")} viewAll={{ href: "/cars", label: t("featuredCarsViewAll") }}>
        {featuredCars.map((listing, index) => (
          <CarListingCard key={listing.id} listing={listing} photoGradient={CAR_PHOTO_GRADIENTS[index % CAR_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={favoriteIds.has(listing.id)} priority={carPriorityIndices.has(index)} />
        ))}
        {placeholderSpots(featuredCars.length, CARDS_PER_ROW).map((spot, index) => (
          <PlaceholderCard key={`empty-${index}`} kind="car" href="/post-car" heading={t("placeholderCarHeading")} body={t("placeholderCarBody")} cta={t("placeholderCarCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
        ))}
      </HomeRow>

      <HomeRow heading={t("featuredItemsHeading")} viewAll={{ href: "/products", label: t("featuredItemsViewAll") }}>
        {featuredItems.map((listing, index) => (
          <ProductListingCard key={listing.id} listing={listing} photoGradient={ITEM_PHOTO_GRADIENTS[index % ITEM_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={favoriteIds.has(listing.id)} priority={itemPriorityIndices.has(index)} />
        ))}
        {placeholderSpots(featuredItems.length, CARDS_PER_ROW).map((spot, index) => (
          <PlaceholderCard key={`empty-${index}`} kind="item" href="/post-product" heading={t("placeholderItemHeading")} body={t("placeholderItemBody")} cta={t("placeholderItemCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
        ))}
      </HomeRow>

      {/* Charlie hand-enters these from /admin/businesses. */}
      <HomeRow heading={t("businessesHeading")} viewAll={{ href: "/services", label: t("businessesViewAll") }} stacked>
        {featuredBusinesses.map((business) => (
          <BusinessTile key={business.id} business={business} />
        ))}
        {placeholderSpots(featuredBusinesses.length, CARDS_PER_ROW).map((spot, index) => (
          <PlaceholderCard key={`empty-${index}`} kind="business" href="/post-business" heading={t("placeholderBusinessHeading")} body={t("placeholderBusinessBody")} cta={t("placeholderBusinessCta")} small className={spot} />
        ))}
      </HomeRow>

      {/* "Special promotions", Charlie's own idea and separate from the
          banner ads; he manages them at /admin/ads (placement:
          special_offers). Up to CARDS_PER_ROW, no rotation. */}
      <HomeRow heading={t("specialOffersHeading")} note={t("adsNote")}>
        {specialOffers.slice(0, CARDS_PER_ROW).map((offer) => (
          <SpecialOfferCard key={offer.id} offer={offer} compact />
        ))}
        {placeholderSpots(Math.min(specialOffers.length, CARDS_PER_ROW), CARDS_PER_ROW).map((spot, index) => (
          <PlaceholderCard key={`empty-${index}`} kind="offer" href="/advertise" heading={t("placeholderOfferHeading")} body={t("placeholderOfferBody")} cta={t("placeholderOfferCta")} tall className={spot} />
        ))}
      </HomeRow>

      {/* ---------- HOW IT WORKS ---------- */}
      <section id="how" className="py-16">
        <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
          <h2 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("howHeading")}</h2>
          <div className="mt-8.5 grid grid-cols-1 gap-7.5 md:grid-cols-3">
            {howSteps.map((step) => (
              <div key={step.heading}>
                <div className="mb-2.5 font-display text-[2.6rem] font-bold leading-none text-brass/90">
                  {step.num}
                </div>
                <h3 className="mb-2 font-display text-xl font-semibold text-ink">
                  {step.heading}
                </h3>
                <p className="max-w-[32ch] text-sm text-ink-soft">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- CTA STRIP ---------- */}
      <section className="bg-rust py-11 text-center text-paper">
        <div className="mx-auto max-w-[1600px] px-8">
          <h2 className="mb-2.5 font-display text-[1.7rem] font-semibold text-paper">
            {t("ctaHeading")}
          </h2>
          <p className="mb-5.5 text-[0.96rem] opacity-90">{t("ctaBody")}</p>
          <Link
            href="/listings"
            className="inline-flex min-h-11 items-center rounded-full bg-paper px-6 font-semibold text-brass transition-colors hover:bg-white"
          >
            {t("ctaButton")}
          </Link>
        </div>
      </section>
    </main>
  );
}
