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
      <div className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 sm:py-11 lg:py-14">
        <div className="mb-8">
          <h1 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("heading")}</h1>
          <p className="mt-1 max-w-[52ch] text-ink-soft">{t("subhead")}</p>
        </div>

        {/* Suspense because the grid reads the filter from the address. */}
        <Suspense fallback={null}>
          <OffersGrid offers={offers} />
        </Suspense>
      </div>
    </main>
  );
}
