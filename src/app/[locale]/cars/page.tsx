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
import Image from "next/image";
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
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8 py-8 sm:py-11 lg:py-14">
        {/* Our own drawing, like the Events page's (the owner's side,
            2026-12-30: "more visual", then "more classy": an evening
            scene in navy, wine red and warm light). A changed drawing needs
            a new file name, or browsers keep showing the old one. */}
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-ink text-white">
          <Image src="/cars/header-evening.svg" alt="" fill priority className="object-cover object-[70%_100%] sm:object-right-bottom" />
          <div className="absolute inset-0 bg-gradient-to-b from-ink/75 via-ink/20 to-transparent sm:bg-gradient-to-r sm:from-ink/70 sm:via-ink/20" />
          <div className="relative px-6 pb-40 pt-7 sm:max-w-[60%] sm:px-10 sm:pb-24 sm:pt-10 lg:max-w-[45%] lg:pb-28 lg:pt-12">
            <h1 className="font-display text-[clamp(2.1rem,9vw,3.25rem)] font-bold leading-tight tracking-tight">{t("heading")}</h1>
            <p className="mt-2 max-w-[34ch] text-lg leading-snug text-white/90 sm:text-xl">{t("subhead")}</p>
            <Link href="/post-car" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-semibold text-ink transition-colors hover:bg-canvas-deep">
              {t("sellYourCar")}
            </Link>
          </div>
        </div>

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
