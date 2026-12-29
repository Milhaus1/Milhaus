// src/app/[locale]/unsubscribe/page.tsx
// Where the unsubscribe links in alert emails lead (2026-12-29). No
// sign-in, one tap. It takes a tap because mail scanners open every link
// in an email by themselves, and would unsubscribe people who never asked.
// It never shows whose link it is.

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { unsubscribe } from "@/app/[locale]/unsubscribe/actions";
import { Link } from "@/i18n/navigation";
import { isUuid, personOf } from "@/lib/alerts";
import { cleanFilters, describeSearch, isSearchKind } from "@/lib/saved-search";
import { createAdminClient } from "@/lib/supabase/admin";

const primary = "min-h-12 rounded-full bg-brass px-7 font-semibold text-paper hover:bg-brass-deep";
const secondary = "min-h-12 rounded-full border border-ink/30 px-7 font-semibold text-ink hover:border-ink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("UnsubscribePage");
  // no-referrer: the link's secret isn't passed on to the next site.
  return { title: t("heading"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string; s?: string; done?: string }>;
}) {
  const { t: token, s: searchId, done } = await searchParams;
  const t = await getTranslations("UnsubscribePage");
  const admin = createAdminClient();
  const userId = done ? null : await personOf(admin, token);

  let search: string | null = null;
  if (userId && isUuid(searchId)) {
    const { data } = await admin.from("saved_searches").select("kind, filters").eq("id", searchId).eq("user_id", userId).maybeSingle();
    if (data && isSearchKind(data.kind)) {
      const [tSearch, tAmenity] = await Promise.all([getTranslations("SavedSearch"), getTranslations("Amenities")]);
      search = describeSearch(data.kind, cleanFilters(data.kind, data.filters), tSearch as (key: string) => string, tAmenity as (key: string) => string);
    }
  }

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-[600px] px-5 py-12 sm:px-8 lg:py-16">
        <h1 className="mb-3 font-display text-[clamp(1.6rem,7vw,2.1rem)] font-bold tracking-tight text-ink">
          {done ? t("doneHeading") : t("heading")}
        </h1>
        {done ? (
          <p role="status" className="mb-6 text-lg text-ink-soft">{done === "one" ? t("doneOne") : t("doneAll")}</p>
        ) : userId ? (
          <>
            <p className="mb-6 text-lg text-ink-soft">{search ? t("bodyOne", { search }) : t("bodyAll")}</p>
            <div className="mb-8 flex flex-wrap gap-3">
              {search && (
                <form action={unsubscribe}>
                  <input type="hidden" name="t" value={token} />
                  <input type="hidden" name="s" value={searchId} />
                  <button type="submit" className={primary}>{t("stopOne")}</button>
                </form>
              )}
              <form action={unsubscribe}>
                <input type="hidden" name="t" value={token} />
                <button type="submit" className={search ? secondary : primary}>{t("stopAll")}</button>
              </form>
            </div>
          </>
        ) : (
          <p className="mb-6 text-lg text-ink-soft">{t("invalid")}</p>
        )}
        <Link href="/favorites" className="font-semibold text-brass hover:underline">{t("manage")}</Link>
      </div>
    </main>
  );
}
