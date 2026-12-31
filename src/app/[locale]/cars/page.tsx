// src/app/[locale]/cars/page.tsx
// Browse cars — the second listing type CLAUDE.md's data model always
// anticipated ("type is extensible... e.g. 'car'"), built out at Charlie's
// request. Same review pipeline as housing listings (pending_review ->
// admin approves -> active), same admin dashboard; this page and
// /post-car are the only car-specific additions to an otherwise shared
// engine. Deliberately simpler than the rental browse page — a search box
// and a grid, matching what Charlie actually asked for.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CarsGrid } from "@/components/cars-grid";
import { CarsSidebarBanner } from "@/components/cars-sidebar-banner";
import { MyBasePicker } from "@/components/my-base-picker";
import { PageHero } from "@/components/page-hero";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { getActiveListings } from "@/lib/listings";
import { mixSellers } from "@/lib/mix-sellers";
import { getMyBase, nearFirst } from "@/lib/my-base";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CarsPage");
  return pageMetadata({
    locale: await getLocale(),
    path: "/cars",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function CarsPage() {
  const t = await getTranslations("CarsPage");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const myBase = await getMyBase();
  const [listings, favoriteIds] = await Promise.all([getActiveListings("car"), getFavoriteListingIds(user?.id)]);

  // Sellers mixed, in a new random order on every visit (2026-12-28); see
  // mix-sellers.ts.
  const mixed = nearFirst(mixSellers(listings), myBase);

  return (
    <main className="flex-1">
      {/* Same site-wide sponsor banner as every other category page —
          "Top Navigation → Sponsored Banner → Top Horizontal Filter Bar
          → Item Grid" per the Unified Category UX spec. */}
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1600px] px-5 pb-10 pt-3 sm:px-8 sm:pb-14 sm:pt-4">
        {/* Cars on a road in the evening (the owner's side, 2026-12-30: "more
            visual", then "more classy"). */}
        <PageHero image="/cars/header-evening.svg" heading={t("heading")} subhead={t("subhead")} href="/post-car" button={t("sellYourCar")} />

        <Suspense fallback={null}>
          <CarsGrid
            // A new base starts the grid afresh, or it would keep its first order.
            key={myBase}
            listings={mixed}
            favoriteIds={user ? Array.from(favoriteIds) : null}
            basePicker={<MyBasePicker base={myBase} />}
            sidebar={<CarsSidebarBanner />}
          />
        </Suspense>
      </div>
    </main>
  );
}
