// src/app/[locale]/products/page.tsx
// Buy & Sell — browse items for sale (furniture, electronics, household
// goods, PCS move-out sales). Retired on 2026-10-26, when /products became
// Charlie's Special Offers page (that page moved to /offers the same day
// and stays). Brought back as its own section on 2026-12-12 (Terry, at the
// boss's request), at the URL it had before, so the existing item pages
// (/products/[id]) and posting form (/post-product) work as they are.
// Layout follows Homes and Cars: sponsor banner, drawn header with a "Sell
// something" button, category tiles, filter bar and grid.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MyBasePicker } from "@/components/my-base-picker";
import { PageHero } from "@/components/page-hero";
import { ProductsGrid } from "@/components/products-grid";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { getActiveListings } from "@/lib/listings";
import { getMyBase, nearFirst } from "@/lib/my-base";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ProductsPage");
  return pageMetadata({
    locale: await getLocale(),
    path: "/products",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function ProductsPage() {
  const t = await getTranslations("ProductsPage");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const myBase = await getMyBase();
  const [listings, favoriteIds] = await Promise.all([getActiveListings("product"), getFavoriteListingIds(user?.id)]);

  return (
    <main className="flex-1">
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1600px] px-5 pb-10 pt-3 sm:px-8 sm:pb-14 sm:pt-4">
        {/* A moving sale in front of an open garage, in the evening. */}
        <PageHero image="/products/header-evening.svg" heading={t("heading")} subhead={t("subhead")} href="/post-product" button={t("sellSomething")} />

        <Suspense fallback={null}>
          <ProductsGrid
            // A new base starts afresh with its items first.
            key={myBase}
            listings={nearFirst(listings, myBase)}
            favoriteIds={user ? Array.from(favoriteIds) : null}
            basePicker={<MyBasePicker base={myBase} />}
          />
        </Suspense>
      </div>
    </main>
  );
}
