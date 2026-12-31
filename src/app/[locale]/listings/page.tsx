// src/app/[locale]/listings/page.tsx
// Browse homes — the dedicated Homes category page the Unified Category
// UX spec calls for (Top Navigation → Sponsored Banner → Top Horizontal
// Filter Bar → Item Grid), matching /cars, /products, /services.
//
// This didn't exist before: Homes browsing only ever lived embedded in
// the homepage's "Open right now" section, reached via a "/#listings"
// hash link. That meant "View all homes" just scrolled you back down to
// the same section already visible on the page you were on — reported
// directly ("Opens a new page and not scrolled down"). This page is the
// fix: a real separate page, same as every other category gets.
//
// Two halves since 2026-11-04 (Charlie's homes-for-sale ask): a
// For rent | For sale switch (in the filter bar since 2026-12-31), each with its own address
// (/listings and /listings?for=sale) so both can be linked and found on
// their own. The filters below only ever see one half, so a rent price
// range never gets mixed up with sale prices.
//
// A third tab since 2026-11-25: Temporary (/listings?for=temporary) —
// furnished short stays priced per night, for the many temporary-living
// companies around the bases (see 20261125120000_add_temporary_living.sql).

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Suspense } from "react";
import { MyBasePicker } from "@/components/my-base-picker";
import { ListingsGrid } from "@/components/listings-grid";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { Link } from "@/i18n/navigation";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { offerFromParam } from "@/lib/listing-prices";
import { getActiveListings } from "@/lib/listings";
import { getMyBase, nearFirst } from "@/lib/my-base";
import { createClient } from "@/lib/supabase/server";
import type { OfferType } from "@/lib/types";

type SearchParams = Promise<{ for?: string }>;

const TAB_PATHS = { rent: "/listings", sale: "/listings?for=sale", temporary: "/listings?for=temporary" } as const;
const POST_PATHS = { rent: "/post", sale: "/post?for=sale", temporary: "/post?for=temporary" } as const;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const t = await getTranslations("ListingsPage");
  const offer = offerFromParam((await searchParams).for);
  // Each tab is its own page as far as search goes — the For sale and
  // Temporary tabs' canonicals keep their ?for= rather than folding into
  // /listings.
  return pageMetadata({
    locale: await getLocale(),
    path: TAB_PATHS[offer],
    title: offer === "sale" ? t("saleMetaTitle") : offer === "temporary" ? t("temporaryMetaTitle") : t("metaTitle"),
    description:
      offer === "sale"
        ? t("saleMetaDescription")
        : offer === "temporary"
          ? t("temporaryMetaDescription")
          : t("metaDescription"),
  });
}

export default async function ListingsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("ListingsPage");
  const { for: forParam } = await searchParams;
  const offer = offerFromParam(forParam);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const myBase = await getMyBase();
  const [allHomes, favoriteIds] = await Promise.all([
    getActiveListings("rental"),
    getFavoriteListingIds(user?.id),
  ]);
  const listings = allHomes.filter((home) => home.offerType === offer);

  const count = (tab: OfferType) => allHomes.filter((home) => home.offerType === tab).length;

  return (
    <main className="flex-1">
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8 py-8 sm:py-11 lg:py-14">
        {/* Our own drawing, like those on Cars and Events (the owner's side,
            2026-12-31): a quiet street in the evening, somebody just moved
            in. A changed drawing needs a new file name, or browsers keep
            showing the old one.
            Up to a tablet's width the text stands above the houses, and the
            picture keeps its height under it: Temporary has a long text. The
            background is the sky's top color, so no edge shows. */}
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-[#0A0E2B] text-white">
          <div className="absolute inset-x-0 bottom-0 h-[330px] lg:h-[356px] xl:h-full">
            <Image src="/homes/header-evening.svg" alt="" fill priority className="object-cover object-[74%_100%] sm:object-right-bottom" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/20 to-transparent lg:bg-gradient-to-r lg:from-ink/70 lg:via-ink/20" />
          <div className="relative px-6 pb-52 pt-7 sm:px-10 sm:pb-56 sm:pt-10 lg:max-w-[45%] lg:pb-28 lg:pt-12">
            <h1 className="font-display text-[clamp(2.1rem,9vw,3.25rem)] font-bold leading-tight tracking-tight">
              {offer === "sale" ? t("saleHeading") : offer === "temporary" ? t("temporaryHeading") : t("heading")}
            </h1>
            <p className="mt-2 max-w-[38ch] text-lg sm:max-w-[52ch] lg:max-w-[38ch] leading-snug text-white/90 sm:text-xl">
              {offer === "sale" ? t("saleSubhead") : offer === "temporary" ? t("temporarySubhead") : t("subhead")}
            </p>
            <Link
              href={POST_PATHS[offer]}
              className="mt-5 inline-flex min-h-12 items-center rounded-full bg-white px-6 py-2 font-semibold text-ink transition-colors hover:bg-canvas-deep"
            >
              {offer === "sale" ? t("postAHomeForSale") : offer === "temporary" ? t("postTemporary") : t("postAHome")}
            </Link>
          </div>
        </div>

        <Suspense fallback={null}>
          <ListingsGrid
            // A new base starts afresh with its homes first.
            key={`${offer}-${myBase}`}
            listings={nearFirst(listings, myBase)}
            counts={{ rent: count("rent"), sale: count("sale"), temporary: count("temporary") }}
            favoriteIds={user ? Array.from(favoriteIds) : null}
            basePicker={<MyBasePicker base={myBase} />}
            offer={offer}
          />
        </Suspense>
      </div>
    </main>
  );
}
