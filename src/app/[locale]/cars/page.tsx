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
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { Link } from "@/i18n/navigation";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { getActiveListings } from "@/lib/listings";
import { mixSellers } from "@/lib/mix-sellers";
import { getMyBase, nearFirst } from "@/lib/my-base";
import { parseSearchParam } from "@/lib/saved-search";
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

type SearchParams = Promise<{ q?: string; base?: string; search?: string }>;

export default async function CarsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("CarsPage");
  const { q, base, search } = await searchParams;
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
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8 py-8 sm:py-11 lg:py-14">
        <div className="flex flex-col gap-8 lg:flex-row">
          <div className="min-w-0 flex-1">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
              <div>
                <h1 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("heading")}</h1>
                <p className="mt-1 max-w-[52ch] text-ink-soft">{t("subhead")}</p>
              </div>
              <Link
                href="/post-car"
                className="whitespace-nowrap rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
              >
                {t("sellYourCar")}
              </Link>
            </div>

            <MyBasePicker base={myBase} className="mb-6" />


            <Suspense fallback={null}>
              <CarsGrid
                // A new base starts the grid afresh, or it would keep its first order.
                key={`${myBase}${search}`}
                listings={mixed}
                initialQuery={q}
                initialBase={base}
                initialSearch={parseSearchParam("car", search)}
                favoriteIds={user ? Array.from(favoriteIds) : null}
              />
            </Suspense>
          </div>

          <CarsSidebarBanner />
        </div>
      </div>
    </main>
  );
}
