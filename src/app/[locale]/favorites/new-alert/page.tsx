// src/app/[locale]/favorites/new-alert/page.tsx
// Where someone lands who tapped "Email me new matches" signed out: after
// signing in, their search is still here and one tap saves it. Opening
// this page by itself saves nothing, or a link sent by somebody else could
// sign people up for emails.

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { SaveAlertButton } from "@/components/save-alert-button";
import { Link } from "@/i18n/navigation";
import { describeSearch, isSearchKind, parseSearchParam, searchPath } from "@/lib/saved-search";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SaveAlert");
  return { title: t("pageHeading"), robots: { index: false, follow: false } };
}

export default async function NewAlertPage({ searchParams }: { searchParams: Promise<{ kind?: string; search?: string }> }) {
  const { kind, search } = await searchParams;
  const prefix = (await getLocale()) === "de" ? "/de" : "";
  if (!isSearchKind(kind)) redirect(`${prefix}/favorites`);
  const filters = parseSearchParam(kind, search) ?? {};
  const [t, tSearch, tAmenity] = await Promise.all([
    getTranslations("SaveAlert"),
    getTranslations("SavedSearch"),
    getTranslations("Amenities"),
  ]);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-[640px] px-5 py-10 sm:px-8 lg:py-14">
        <h1 className="font-display text-[clamp(1.6rem,7vw,2.1rem)] font-bold tracking-tight text-ink">{t("pageHeading")}</h1>
        <p className="mb-6 mt-3 rounded-2xl bg-white p-5 text-lg font-semibold text-ink shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
          {describeSearch(kind, filters, tSearch as (key: string) => string, tAmenity as (key: string) => string)}
        </p>
        <SaveAlertButton kind={kind} filters={filters} signedIn={user !== null} />
        <Link href={searchPath(kind, filters)} className="font-semibold text-brass hover:underline">
          {t("seeMatches")}
        </Link>
      </div>
    </main>
  );
}
