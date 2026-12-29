// src/app/[locale]/favorites/page.tsx
// "My favorites" (the owner's side, 2026-12-29): everything a visitor has
// tapped the heart on. The hearts were there since October, but no page
// showed what had been saved. Signed out, it says what the page is for and
// offers to sign in. Ads that are no longer online can't be shown (the
// database only shows live ads to the public), so it says how many.

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CarListingCard } from "@/components/car-listing-card";
import { ListingCard } from "@/components/listing-card";
import { ProductListingCard } from "@/components/product-listing-card";
import { Link } from "@/i18n/navigation";
import { getFavoriteListings } from "@/lib/favorites-queries";
import { createClient } from "@/lib/supabase/server";

const PHOTO_GRADIENT = "linear-gradient(135deg,#D8C9A8,#A9AE83)";
const buttonClass =
  "inline-flex min-h-11 items-center rounded-full border border-ink/30 px-5 font-semibold text-ink hover:border-ink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("FavoritesPage");
  return { title: t("heading"), robots: { index: false, follow: false } };
}

export default async function FavoritesPage() {
  const t = await getTranslations("FavoritesPage");
  const tNav = await getTranslations("SiteHeader");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { listings, gone } = user ? await getFavoriteListings(user.id) : { listings: [], gone: 0 };

  const groups = [
    { heading: tNav("homes"), items: listings.filter((listing) => listing.type === "rental") },
    { heading: tNav("cars"), items: listings.filter((listing) => listing.type === "car") },
    { heading: tNav("buySell"), items: listings.filter((listing) => listing.type === "product") },
  ].filter((group) => group.items.length > 0);

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-[1600px] px-5 py-10 sm:px-8 lg:py-14">
        <h1 className="font-display text-[clamp(1.6rem,7vw,2.1rem)] font-bold tracking-tight text-ink">{t("heading")}</h1>

        {groups.length === 0 && (
          <div className="mt-3 max-w-[52ch]">
            <p className="text-lg text-ink-soft">{user ? t("empty") : t("signedOut")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {!user && (
                <Link
                  href="/sign-in?next=/favorites"
                  className="inline-flex min-h-11 items-center rounded-full bg-brass px-6 font-semibold text-paper hover:bg-brass-deep"
                >
                  {tNav("signIn")}
                </Link>
              )}
              <Link href="/listings" className={buttonClass}>{tNav("homes")}</Link>
              <Link href="/cars" className={buttonClass}>{tNav("cars")}</Link>
              <Link href="/products" className={buttonClass}>{tNav("buySell")}</Link>
            </div>
          </div>
        )}

        {gone > 0 && <p className="mt-3 text-ink-soft">{t("gone", { count: gone })}</p>}

        {groups.map((group) => (
          <section key={group.heading} className="mt-9">
            <h2 className="mb-5 font-display text-2xl font-bold tracking-tight text-ink">{group.heading}</h2>
            <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {group.items.map((listing) =>
                listing.type === "car" ? (
                  <CarListingCard key={listing.id} listing={listing} photoGradient={PHOTO_GRADIENT} aspectClassName="aspect-[3/2]" isFavorited />
                ) : listing.type === "product" ? (
                  <ProductListingCard key={listing.id} listing={listing} photoGradient={PHOTO_GRADIENT} aspectClassName="aspect-[3/2]" isFavorited />
                ) : (
                  <ListingCard key={listing.id} listing={listing} photoGradient={PHOTO_GRADIENT} isFavorited />
                ),
              )}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
