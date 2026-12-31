// src/app/[locale]/services/page.tsx
// Browse services — now the Military-Friendly Businesses directory
// (per Terry: "The Services category is the Military-Friendly
// Businesses"), not the self-listed individual-services feature this
// replaced. Charlie hand-enters each business from /admin/businesses;
// there's no post-a-service flow here anymore.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BusinessesGrid } from "@/components/businesses-grid";
import { PageHero } from "@/components/page-hero";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { getActiveBusinesses } from "@/lib/businesses-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ServicesPage");
  return pageMetadata({
    locale: await getLocale(),
    path: "/services",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function ServicesPage() {
  const t = await getTranslations("ServicesPage");
  const businesses = await getActiveBusinesses();

  return (
    <main className="flex-1">
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1600px] px-5 pb-10 pt-3 sm:px-8 sm:pb-14 sm:pt-4">
        {/* A workshop, a moving truck and a cafe in the evening. */}
        <PageHero image="/services/header-evening.svg" heading={t("heading")} subhead={t("subhead")} href="/post-business" button={t("offerSomething")} />

        <Suspense fallback={null}>
          <BusinessesGrid businesses={businesses} />
        </Suspense>
      </div>
    </main>
  );
}
