// src/app/[locale]/post-car/page.tsx
// Post a car ad — mirrors src/app/[locale]/post/page.tsx exactly (same
// auth gate, same redirect-back-after-sign-in), just pointed at
// ListingForm's kind="car" branch instead of the rental fields.

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ListingForm } from "@/components/listing-form";
import { PostingPriceNotice } from "@/components/posting-price-notice";
import { Link, getPathname, redirect } from "@/i18n/navigation";
import { getPostingPriceForProfile } from "@/lib/listing-prices";
import { getProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Sell your car",
  robots: { index: false, follow: false },
};

export default async function PostCarPage() {
  const t = await getTranslations("PostCarPage");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const locale = await getLocale();
    const nextPath = getPathname({ href: "/post-car", locale });
    redirect({ href: `/sign-in?next=${nextPath}`, locale });
    return;
  }

  const profile = await getProfile(user.id);
  const priceEur = await getPostingPriceForProfile("car", profile?.isIndividualLister ?? false);

  return (
    <main className="flex-1 py-14">
      <div className="mx-auto max-w-160 px-8">
        <h1 className="mb-2 font-display text-3xl font-semibold text-ink">{t("heading")}</h1>
        <p className="mb-4 text-ink-soft">{t("body")}</p>
        {/* Bulk upload from a JSON file (Terry, 2026-12-07), for dealers
            with many cars — its own page, not a pop-up. A button, not a
            text link, and it says JSON (Terry: the first link was easy to
            miss and didn't say what it was for). */}
        <Link
          href="/post-car/bulk"
          className="mb-8 inline-flex items-center gap-2 rounded-md border-2 border-ink bg-paper px-4 py-2.5 text-sm font-semibold text-ink hover:bg-ink hover:text-paper"
        >
          <span aria-hidden="true">⇪</span>
          {t("bulkLink")}
        </Link>
        {priceEur !== null && <PostingPriceNotice priceEur={priceEur} />}
        <ListingForm variant="self-list" kind="car" priceEur={priceEur} />
      </div>
    </main>
  );
}
