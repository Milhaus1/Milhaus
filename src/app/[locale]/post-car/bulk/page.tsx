// src/app/[locale]/post-car/bulk/page.tsx
// Post many cars at once from a JSON file (Terry, 2026-12-07: "for anyone
// wanting to use JSON to enter mass numbers of ads … each ad is a
// separate charge"). Open to everyone signed in, reached from the link
// on Post a car. The format is docs/car-feed.md; the work is done by
// BulkCarUpload and saveBulkCar (./actions.ts).

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { BulkCarUpload } from "@/components/bulk-car-upload";
import { Link, getPathname, redirect } from "@/i18n/navigation";
import { getPostingPrice } from "@/lib/listing-prices";
import { createClient } from "@/lib/supabase/server";

// Each saveBulkCar call copies up to 20 photos; give it room. Raised from
// 60 to 120 s on 2026-12-22 for the "paste a link" box: a DealerTeam
// stock export is ~50 MB to download (FEED_LINK_TIMEOUT_MS in actions.ts).
export const maxDuration = 120;

export const metadata: Metadata = {
  title: "Post many cars",
  robots: { index: false, follow: false },
};

export default async function PostCarsBulkPage() {
  const t = await getTranslations("BulkCarUpload");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const locale = await getLocale();
    const nextPath = getPathname({ href: "/post-car/bulk", locale });
    redirect({ href: `/sign-in?next=${nextPath}`, locale });
    return;
  }

  // The normal car price — not the "I'm an individual" free pass (see
  // ./actions.ts for why).
  const priceEur = await getPostingPrice("car");

  return (
    <main className="flex-1 py-14">
      <div className="mx-auto max-w-160 px-8 max-sm:px-4">
        <Link href="/post-car" className="mb-6 inline-block text-sm text-ink-soft hover:text-ink">
          {t("backToForm")}
        </Link>
        <h1 className="mb-2 font-display text-3xl font-semibold text-ink">{t("heading")}</h1>
        <p className="mb-8 text-ink-soft">{t("intro")}</p>
        <BulkCarUpload priceEur={priceEur} />
      </div>
    </main>
  );
}
