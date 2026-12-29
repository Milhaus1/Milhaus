// src/app/[locale]/products/page.tsx
// Buy & Sell — browse items for sale (furniture, electronics, household
// goods, PCS move-out sales). Retired on 2026-10-26, when /products became
// Charlie's Special Offers page (that page moved to /offers the same day
// and stays). Brought back as its own section on 2026-12-12 (Terry, at the
// boss's request), at the URL it had before, so the existing item pages
// (/products/[id]) and posting form (/post-product) work as they are.
// Layout follows /cars: sponsor banner, heading with a "Sell something"
// button, then the filter bar and grid.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { MyBasePicker } from "@/components/my-base-picker";
import { ProductsGrid } from "@/components/products-grid";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { Link } from "@/i18n/navigation";
import { getFavoriteListingIds } from "@/lib/favorites-queries";
import { getActiveListings } from "@/lib/listings";
import { getMyBase, nearFirst } from "@/lib/my-base";
import { parseSearchParam } from "@/lib/saved-search";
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

type SearchParams = Promise<{ q?: string; base?: string; search?: string }>;

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations("ProductsPage");
  const { q, base, search } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const myBase = await getMyBase();
  const [listings, favoriteIds] = await Promise.all([getActiveListings("product"), getFavoriteListingIds(user?.id)]);

  return (
    <main className="flex-1">
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8 py-8 sm:py-11 lg:py-14">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="font-display text-[clamp(1.5rem,7.5vw,2rem)] font-semibold text-ink">{t("heading")}</h1>
            <p className="mt-1 max-w-[52ch] text-ink-soft">{t("subhead")}</p>
          </div>
          <Link
            href="/post-product"
            className="whitespace-nowrap rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
          >
            {t("sellSomething")}
          </Link>
        </div>

        <MyBasePicker base={myBase} className="mb-6" />


        <Suspense fallback={null}>
          <ProductsGrid
            key={search}
            listings={nearFirst(listings, myBase)}
            initialQuery={q}
            initialBase={base}
            initialSearch={parseSearchParam("product", search)}
            favoriteIds={user ? Array.from(favoriteIds) : null}
          />
        </Suspense>
      </div>
    </main>
  );
}
