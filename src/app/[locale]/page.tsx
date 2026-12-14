// src/app/[locale]/page.tsx
// Landing + browse page — ported from
// /design-reference/milhaus-landing-mockup.html. Combines the marketing
// hero with the live listings grid, matching the mockup's single-page
// structure. Listing data is read live from Supabase.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { BusinessCard } from "@/components/business-card";
import { CarListingCard } from "@/components/car-listing-card";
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
// Homes/Cars/Businesses each have their own category-spec aspect ratio
// on their own dedicated browse pages — but on the homepage, these
// "Featured X" rows should read as the same card size, so every card
// here overrides to this one shared ratio instead.
const FEATURED_CARD_ASPECT = "aspect-[16/9]";

type SearchParams = Promise<{ searchFailed?: string }>;

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("HomePage");
  const { searchFailed } = await searchParams;
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [homesForRent, homesForSale, temporaryHomes, featuredCars, featuredItems, featuredBusinesses, specialOffers, favoriteIds] = await Promise.all([
    getFeaturedListings("rental", CARDS_PER_ROW, "rent"),
    getFeaturedListings("rental", 1, "sale"),
    getFeaturedListings("rental", CARDS_PER_ROW, "temporary"),
    getFeaturedListings("car", CARDS_PER_ROW),
    getFeaturedListings("product", CARDS_PER_ROW),
    getFeaturedBusinesses(CARDS_PER_ROW),
    getActiveAdSlots("special_offers"),
    getFavoriteListingIds(user?.id),
  ]);

  // Featured Homes: one for sale and the rest for rent (Charlie,
  // 2026-11-04: two for rent and one for sale when the row was 3 wide;
  // with 4 per row it's three for rent and one for sale), topped up from
  // whichever kind there's more of so the row stays full while one side
  // is thin.
  const featuredRentals = [
    ...homesForRent.slice(0, CARDS_PER_ROW - Math.min(homesForSale.length, 1)),
    ...homesForSale,
  ].slice(0, CARDS_PER_ROW);

  // Every card in a Featured row's first (only) line is a real LCP
  // candidate, not just whichever renders a photo first — see
  // firstPhotoIndices' own comment for why a single findIndex wasn't
  // enough. Every row renders CARDS_PER_ROW wide here.
  const rentalPriorityIndices = firstPhotoIndices(featuredRentals, (listing) => listing.photos.length > 0, CARDS_PER_ROW);
  const temporaryPriorityIndices = firstPhotoIndices(temporaryHomes, (listing) => listing.photos.length > 0, CARDS_PER_ROW);
  const carPriorityIndices = firstPhotoIndices(featuredCars, (listing) => listing.photos.length > 0, CARDS_PER_ROW);
  const itemPriorityIndices = firstPhotoIndices(featuredItems, (listing) => listing.photos.length > 0, CARDS_PER_ROW);
  const businessPriorityIndices = firstPhotoIndices(featuredBusinesses, (business) => Boolean(business.coverImageUrl), CARDS_PER_ROW);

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

      {/* ---------- PHOTO HERO + UNIFIED SEARCH ---------- */}
      {/* One search box across all four categories, not four separate
          ones — the actual fix for "how would someone even know Items
          for sale is where a baby crib would be." Submits to /search,
          which fans out across every listing type plus businesses and
          events (Terry: the bar was only ever finding Cars/Rentals/Items
          for sale/Services) unless a specific listing category is picked
          from this dropdown — businesses/events have no dropdown entry
          of their own, so they're only ever part of "all categories". */}
      {/* Below lg the photo is in normal flow: a ~2.36:1 photo at phone
          width is only ~165px tall, so the old fixed text-4xl headline ran
          half on the photo, half off it. Now the headline + subheads stay on
          the photo there (absolute, pinned to the section's top, with a
          viewport-scaled font size so it always fits inside the photo's own
          height), and only the search form sits below on bg-ink. lg+ keeps
          the full overlay, with the text over the open sky on the right. */}
      {/* lg:min-h = the photo's own height (672/1584 of the width), so the
          section is never shorter than the photo (fixed 620/680px used to
          crop its bottom on wide screens) nor needlessly taller (an empty
          navy band at ~1024px). Update this ratio if the photo's shape
          changes. */}
      {/* Capped at 680px tall (Charlie, 2026-11-09: "the main hero image
          seems to enlarge when looking on a desktop screen, but is correct
          on a laptop screen"). Uncapped, 42.42vw made it ~815px tall on a
          1920px monitor and ~1086px on a 2560px one — filling the screen
          and stretching a 1584px-wide photo. 680px is the height it
          reaches at 1600px wide, the site's content width, so laptops
          look exactly as before. Wider than that, the photo keeps filling
          the width and object-cover + object-bottom trims only the plain
          sky off its top (the flag, house and the "Germany Feels Like
          Home" lettering at the bottom stay whole). Past 1920px the photo
          stops widening too — any wider and the trim would reach the
          flag — and its edges fade into the navy instead. */}
      <section className="relative overflow-hidden bg-ink lg:min-h-[min(42.42vw,680px)]">
        <div className="relative lg:absolute lg:inset-x-0 lg:top-0 lg:mx-auto lg:h-[min(42.42vw,680px)] lg:max-w-[1920px]">
          {/* No `fill` any more — intrinsic width/height (the photo's own
              1584x672) scaled to w-full/h-auto instead. `fill` + any
              object-fit always means either cropping (cover) or side
              letterboxing (contain) whenever the section's own box ratio
              doesn't exactly match the photo's — and those ratios
              disagreed at different breakpoints in different directions
              (sometimes needing to crop top/bottom, sometimes left/
              right), which is why nothing looked right at every screen
              size. Sizing the image by its own aspect ratio instead
              means it always spans the full width with zero side bars
              and zero cropping — both the flag/house (top) and "Germany
              Feels Like Home" (bottom-right, baked into the photo) are
              always fully visible. The image is naturally shorter than
              the section's own min-height on most viewports (e.g. phones
              — narrow width means a short proportional height here); the
              section's bg-ink fills that remaining space below the photo
              itself, which is also where the search form ends up sitting
              once there isn't enough photo to put it over. priority —
              this is the largest above-the-fold element on the homepage,
              i.e. almost certainly the page's own LCP candidate. */}
          <Image src={heroImageUrl} alt="" width={1584} height={672} sizes="100vw" className="block h-auto w-full lg:h-full lg:object-cover lg:object-bottom" priority />
          {/* Lighter again, second pass — the new hero photo has "Germany
              Feels Like Home" baked into its own bottom-right corner now
              (see the removed scriptTagline overlay above), and the
              original from-ink/55 was dark enough to wash that out. Just
              enough left for the mono tagline strip (when it lands over
              the photo rather than the plain bg-ink below it) to read;
              the headline/search area leans on its own drop-shadow and
              the search box's solid white card for contrast, not this
              gradient. Sized to exactly match the image above (this div
              is a sibling, same parent, so it stretches to the parent's
              content-driven height — the image's own natural height, not
              the full section). */}
          <div className="absolute inset-0 bg-gradient-to-t from-ink/35 via-ink/10 to-transparent" />
          {/* Phones/tablets only — the headline + subheads sit over the
              photo's light sky there; this keeps white text legible. */}
          <div className="absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/30 to-transparent lg:hidden" />
          {/* Screens wider than 1920px only: soft navy edges where the
              photo stops, instead of a hard line against the background. */}
          <div className="absolute inset-y-0 left-0 hidden w-32 bg-gradient-to-r from-ink to-transparent min-[1921px]:block" />
          <div className="absolute inset-y-0 right-0 hidden w-32 bg-gradient-to-l from-ink to-transparent min-[1921px]:block" />
        </div>

        {/* Not `relative` below lg on purpose: the headline inside is
            absolutely positioned against the section itself (i.e. the top
            of the photo) there. */}
        <div className="mx-auto flex max-w-[1600px] flex-col justify-start px-5 pb-10 pt-6 sm:px-8 sm:pb-14 sm:pt-8 lg:relative lg:pb-10 lg:pt-10">
          {/* Charlie's new hero photo has its visual interest (the house,
              flag) on the left — per his annotated mockup, the text and
              search bar move to the right half on larger screens so they
              sit over open sky instead of competing with the photo.
              Unconstrained (full-width, left-aligned) below lg, same as
              before. 760px, not the original 620px — Charlie's later ask
              for a wider search bar; still comfortably inside the hero's
              own open-sky area on the right at lg+. lg:w-full alongside
              lg:ml-auto is required, not decorative — a flex-col child
              with an auto margin on its cross axis (left/right, here)
              disables the default stretch-to-fill behavior per the
              flexbox spec, so without an explicit width this div (and
              everything in it — headline, subhead, search form) was
              shrink-wrapping to whichever child's content happened to be
              narrowest, instead of all sharing one consistent 760px box;
              that's what was reading as "not lined up" against Charlie's
              mockup. */}
          <div className="lg:ml-auto lg:w-full lg:max-w-[760px]">
            {/* Headline + both subhead lines are one block, on the photo at
                every size. Below lg it's absolute against the section's top
                (the photo) with vw-scaled type so all of it fits inside the
                photo's own ~42.42vw height; lg+ it's back in normal flow. */}
            <div className="absolute inset-x-0 top-0 px-5 pt-[3.5vw] sm:px-8 lg:static lg:mb-6 lg:px-0 lg:pt-0">
              <h1 className="mb-[1.5vw] font-display text-[clamp(1.25rem,6.2vw,3rem)] font-bold leading-[1.1] tracking-tight text-paper drop-shadow-[0_2px_16px_rgba(0,0,0,0.55)] lg:mb-3 lg:text-5xl">
                {t("headlineLine1")} {t("headlineLine2")}
              </h1>

              {/* Two lines per Charlie's updated mockup (was one combined
                  sentence) — the categories list and the audience line read
                  as two distinct ideas there, not one run-on. */}
              <p className="max-w-[56ch] text-[clamp(0.78rem,3.5vw,1.125rem)] leading-snug text-paper/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)] lg:text-lg">
                {t("subheadCategories")}
              </p>
              <p className="max-w-[56ch] text-[clamp(0.78rem,3.5vw,1.125rem)] leading-snug text-paper/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)] lg:text-lg">
                {t("subheadAudience")}
              </p>
            </div>

            {/* search/page.tsx redirects here with ?searchFailed=<query>
                when nothing matched in any category — the one case that
                dispatcher can't send anywhere else (see its own header
                comment). */}
            {searchFailed && <HeroSearchAlert message={t("heroSearchNoResults", { query: searchFailed })} />}

            {/* Back to one line (Terry's call) from sm: up — stacks below
                that. The three non-input controls (category/location/
                button) are flex-none, sized to their own short text, so
                the search input — the one thing that actually needs the
                most room — gets whatever's left via flex-1, with
                min-w-[170px] as a floor rather than letting it shrink
                toward zero the way flex-1 alone would. If this is ever a
                few px over on the narrowest lg-width browsers, the card
                just renders a hair wider than the column's own 760px cap
                (no overflow-hidden on the container above) rather than
                clipping anything — a safer failure mode than truncated
                text. */}
            <form
              action={searchAction}
              className="flex flex-col gap-2 rounded-md bg-paper p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.3)] sm:flex-row sm:items-center"
            >
              <input
                type="search"
                name="q"
                defaultValue={searchFailed ?? ""}
                placeholder={t("heroSearchPlaceholder")}
                className="min-w-[170px] flex-1 rounded-md border border-canvas-deep bg-canvas px-3 py-2.5 text-sm text-charcoal placeholder:text-charcoal/40 focus:border-olive focus:outline-none"
              />
              <select
                name="category"
                defaultValue=""
                className="flex-none rounded-md border border-canvas-deep bg-canvas py-2.5 pl-2.5 pr-1 text-sm text-charcoal focus:border-olive focus:outline-none"
              >
                <option value="">{t("heroAllCategories")}</option>
                <option value="rental">{t("heroCategoryHomesForRent")}</option>
                <option value="rental_sale">{t("heroCategoryHomesForSale")}</option>
                <option value="rental_temporary">{t("heroCategoryTemporary")}</option>
                <option value="car">{t("heroCategoryCars")}</option>
                <option value="product">{t("heroCategoryItems")}</option>
                <option value="service">{t("heroCategoryServices")}</option>
              </select>
              {/* A fixed-list <select> rather than free-text — "Location"
                  in the mockup reads like it could be freeform/
                  autocomplete, but this site only ever filters by the same
                  fixed set of bases everywhere else, so a select keeps
                  this consistent rather than accepting text that wouldn't
                  actually match anything. */}
              <select
                name="base"
                defaultValue=""
                // w-28, not left to size itself: a plain <select> auto-
                // sizes to its *widest option* (BASE_NAMES has
                // "Kaiserslautern", 14 characters), not the much shorter
                // "Location" placeholder actually shown — that's what
                // read as too much padding. A real selection longer than
                // this box just displays truncated, same trade-off any
                // fixed-width select makes.
                className="w-full flex-none rounded-md sm:w-28 border border-canvas-deep bg-canvas py-2.5 pl-2.5 pr-1 text-sm text-charcoal focus:border-olive focus:outline-none"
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
                className="flex-none whitespace-nowrap rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
              >
                {t("searchButton")}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              {/* Same drop-shadow fix as the headline/subhead above, plus
                  full opacity instead of /70, which read as barely-there
                  against the photo's bright sunset sky. The script
                  "Germany Feels Like Home" tagline that used to render
                  here as a separate <p> is gone — Charlie's new hero
                  photo has that same line baked into the photo itself
                  (bottom-right corner), so the HTML version would've
                  just duplicated it. */}
              <p className="font-mono text-xs uppercase tracking-[0.1em] text-paper drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                {t("heroTagline")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* One site-wide scrolling banner instead of the four separate
          per-card "Sponsored spot" boxes this replaced — moved to right
          below the hero (Charlie's call; used to sit above it) so the
          photo itself is the first thing a visitor sees. */}
      <SponsorBannerCarousel />

      {/* ---------- FEATURED HOMES / FEATURED CARS ---------- */}
      {/* Per Charlie's frontpage mockup — dedicated rows with the full
          card treatment (photo, badges, price/specs). The Featured rows
          (these two, Businesses and Special Offers) always render, and
          every spot real posts don't fill shows an invitation card
          ("Your home could be here", src/components/placeholder-card.tsx
          — Terry, 2026-11-14, when the demo content came off the live
          site). Before that, an empty row showed one wide "coming soon"
          box and a half-empty row just had gaps. */}
      <section className="py-11">
        <div className="mx-auto max-w-[1600px] px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("featuredHomesHeading")}</h2>
            <Link href="/listings" className="text-sm font-semibold text-olive-deep hover:underline">
              {t("featuredHomesViewAll")} →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5.5 sm:grid-cols-2 xl:grid-cols-4">
            {featuredRentals.map((listing, index) => (
              <ListingCard key={listing.id} listing={listing} photoGradient={RENTAL_PHOTO_GRADIENTS[index % RENTAL_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={user ? favoriteIds.has(listing.id) : undefined} priority={rentalPriorityIndices.has(index)} />
            ))}
            {placeholderSpots(featuredRentals.length, CARDS_PER_ROW).map((spot, index) => (
              <PlaceholderCard key={`home-${index}`} kind="home" href="/post" heading={t("placeholderHomeHeading")} body={t("placeholderHomeBody")} cta={t("placeholderHomeCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- TEMPORARY LIVING ---------- */}
      {/* Its own row of 4 (Charlie's email, 2026-12-14: "adding TLA also
          to the front page"; Terry chose a row of its own over mixing it
          into Featured Homes). Never labelled "TLA approved" — CLAUDE.md
          rule 1. Adding it shifted the cream / beige alternation of every
          row below by one step. */}
      <section className="bg-canvas-deep py-11">
        <div className="mx-auto max-w-[1600px] px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("featuredTemporaryHeading")}</h2>
            <Link href="/listings?for=temporary" className="text-sm font-semibold text-olive-deep hover:underline">
              {t("featuredTemporaryViewAll")} →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5.5 sm:grid-cols-2 xl:grid-cols-4">
            {temporaryHomes.map((listing, index) => (
              <ListingCard key={listing.id} listing={listing} photoGradient={RENTAL_PHOTO_GRADIENTS[index % RENTAL_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={user ? favoriteIds.has(listing.id) : undefined} priority={temporaryPriorityIndices.has(index)} />
            ))}
            {placeholderSpots(temporaryHomes.length, CARDS_PER_ROW).map((spot, index) => (
              <PlaceholderCard key={`temporary-${index}`} kind="home" href="/post?for=temporary" heading={t("placeholderTemporaryHeading")} body={t("placeholderTemporaryBody")} cta={t("placeholderTemporaryCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
            ))}
          </div>
        </div>
      </section>

      <section className="py-11">
        <div className="mx-auto max-w-[1600px] px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("featuredCarsHeading")}</h2>
            <Link href="/cars" className="text-sm font-semibold text-olive-deep hover:underline">
              {t("featuredCarsViewAll")} →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5.5 sm:grid-cols-2 xl:grid-cols-4">
            {featuredCars.map((listing, index) => (
              <CarListingCard key={listing.id} listing={listing} photoGradient={CAR_PHOTO_GRADIENTS[index % CAR_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={user ? favoriteIds.has(listing.id) : undefined} priority={carPriorityIndices.has(index)} />
            ))}
            {placeholderSpots(featuredCars.length, CARDS_PER_ROW).map((spot, index) => (
              <PlaceholderCard key={`car-${index}`} kind="car" href="/post-car" heading={t("placeholderCarHeading")} body={t("placeholderCarBody")} cta={t("placeholderCarCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- FEATURED BUY & SELL ---------- */}
      {/* Back on 2026-12-12 (Terry, the boss's request), 4 cards like every
          other row. Rows alternate cream / beige; this one is beige since
          Temporary Living's row went in above it (2026-12-14). */}
      <section className="bg-canvas-deep py-11">
        <div className="mx-auto max-w-[1600px] px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("featuredItemsHeading")}</h2>
            <Link href="/products" className="text-sm font-semibold text-olive-deep hover:underline">
              {t("featuredItemsViewAll")} →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5.5 sm:grid-cols-2 xl:grid-cols-4">
            {featuredItems.map((listing, index) => (
              <ProductListingCard key={listing.id} listing={listing} photoGradient={ITEM_PHOTO_GRADIENTS[index % ITEM_PHOTO_GRADIENTS.length]} aspectClassName={FEATURED_CARD_ASPECT} isFavorited={user ? favoriteIds.has(listing.id) : undefined} priority={itemPriorityIndices.has(index)} />
            ))}
            {placeholderSpots(featuredItems.length, CARDS_PER_ROW).map((spot, index) => (
              <PlaceholderCard key={`item-${index}`} kind="item" href="/post-product" heading={t("placeholderItemHeading")} body={t("placeholderItemBody")} cta={t("placeholderItemCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- MILITARY-FRIENDLY BUSINESSES ---------- */}
      {/* Charlie hand-enters these from /admin/businesses. */}
      <section className="py-11">
        <div className="mx-auto max-w-[1600px] px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("businessesHeading")}</h2>
            <Link href="/services" className="text-sm font-semibold text-olive-deep hover:underline">
              {t("businessesViewAll")} →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {featuredBusinesses.map((business, index) => (
              <BusinessCard key={business.id} business={business} aspectClassName={FEATURED_CARD_ASPECT} priority={businessPriorityIndices.has(index)} />
            ))}
            {placeholderSpots(featuredBusinesses.length, CARDS_PER_ROW).map((spot, index) => (
              <PlaceholderCard key={`business-${index}`} kind="business" href="/post-business" heading={t("placeholderBusinessHeading")} body={t("placeholderBusinessBody")} cta={t("placeholderBusinessCta")} aspectClassName={FEATURED_CARD_ASPECT} className={spot} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- SPECIAL OFFERS ---------- */}
      {/* Replaces the old "Featured Buy & Sell" preview of real product
          listings, per Charlie's ask — these are "special promotions,"
          his own distinct concept from both real Buy & Sell inventory
          and the site's banner ads. Charlie manages them at /admin/ads
          (placement: special_offers) — same simple system as the
          site banner / cars sidebar ad, just a third placement, rather
          than a whole new content type + admin page. Cards are as wide
          as the Homes/Cars/Services cards (stretch to fill their grid
          column) with a fixed 600px height — first built at a literal
          300x600 to match /cars' sidebar ad exactly, but that read as
          too narrow next to the other cards' width, per Terry. Up to
          CARDS_PER_ROW (4 since 2026-11-10) shown at once, no rotation. Was
          hidden until Charlie had added one; since 2026-11-14 empty spots
          show "Your offer could be here" cards linking to /advertise. No real Buy & Sell
          inventory or /products page/nav were touched by this change.
          Buy & Sell itself came back as its own row above on 2026-12-12. */}
      <section className="bg-canvas-deep py-11">
        <div className="mx-auto max-w-[1600px] px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("specialOffersHeading")}</h2>
          </div>
          <div className="grid grid-cols-1 gap-5.5 sm:grid-cols-2 xl:grid-cols-4">
            {specialOffers.slice(0, CARDS_PER_ROW).map((offer, index) => (
              <SpecialOfferCard key={offer.id} offer={offer} priority={index === 0} />
            ))}
            {placeholderSpots(Math.min(specialOffers.length, CARDS_PER_ROW), CARDS_PER_ROW).map((spot, index) => (
              <PlaceholderCard key={`offer-${index}`} kind="offer" href="/advertise" heading={t("placeholderOfferHeading")} body={t("placeholderOfferBody")} cta={t("placeholderOfferCta")} tall className={spot} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- HOW IT WORKS ---------- */}
      <section id="how" className="py-18">
        <div className="mx-auto max-w-[1600px] px-8">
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
            className="inline-block rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
          >
            {t("ctaButton")}
          </Link>
        </div>
      </section>
    </main>
  );
}
