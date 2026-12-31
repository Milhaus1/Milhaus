// src/app/[locale]/offers/page.tsx
// "Special Offers": paid banners from local businesses (moved here from
// /products on 2026-10-26). Bought on /advertise or added in Admin → Ads
// (placement: special_offers). Since 2026-12-31 wide banners, two in a row,
// with a filter by industry once there are many (offers-grid.tsx). The order is new on every
// visit, so nobody who pays is always at the bottom.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { OffersGrid } from "@/components/offers-grid";
import { PageHero } from "@/components/page-hero";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { getActiveAdSlots } from "@/lib/ad-slots-queries";
import { shuffled } from "@/lib/mix-sellers";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("OffersPage");
  return pageMetadata({
    locale: await getLocale(),
    path: "/offers",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function OffersPage() {
  const t = await getTranslations("OffersPage");
  const offers = shuffled(await getActiveAdSlots("special_offers"));

  return (
    <main className="flex-1">
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1600px] px-5 pb-10 pt-3 sm:px-8 sm:pb-14 sm:pt-4">
        {/* A shopping street in the evening. The button leads to the ad spots. */}
        <PageHero image="/offers/header-evening.svg" heading={t("heading")} subhead={t("subhead")} href="/advertise" button={t("advertise")} />

        {/* Suspense because the grid reads the filter from the address. */}
        <Suspense fallback={null}>
          <OffersGrid offers={offers} />
        </Suspense>
      </div>
    </main>
  );
}
