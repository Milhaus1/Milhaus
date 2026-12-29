// src/app/[locale]/favorites/page.tsx
// "My Milhaus" (the owner's side, 2026-12-29): the visitor's own page.
// Their email alerts, everything they tapped the heart on, and one place
// to stop every email or delete it all. The hearts were there since
// October, but no page showed what had been saved. Signed out, it says
// what the page is for and offers to sign in. Ads that are no longer
// online can't be shown (the database only shows live ads to the public),
// so it says how many.

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  deleteAlert,
  deleteAllSaved,
  removeGoneFavorites,
  setAlertEmails,
  setFavoriteUpdates,
  stopAllEmails,
} from "@/app/actions/alerts";
import { CarListingCard } from "@/components/car-listing-card";
import { ListingCard } from "@/components/listing-card";
import { ProductListingCard } from "@/components/product-listing-card";
import { Link } from "@/i18n/navigation";
import { getFavoriteListings } from "@/lib/favorites-queries";
import { cleanFilters, describeSearch, isSearchKind, searchPath } from "@/lib/saved-search";
import { createClient } from "@/lib/supabase/server";

const PHOTO_GRADIENT = "linear-gradient(135deg,#D8C9A8,#A9AE83)";
const buttonClass =
  "inline-flex min-h-11 items-center rounded-full border border-ink/30 px-5 font-semibold text-ink hover:border-ink";
const quietButton = "min-h-11 font-semibold text-ink-soft underline underline-offset-4 hover:text-ink";
const panel = "rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgba(16,24,66,0.07)]";
const h2 = "font-display text-2xl font-bold tracking-tight text-ink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("FavoritesPage");
  return { title: t("heading"), robots: { index: false, follow: false } };
}

/** An on/off switch that works without JavaScript: a button that sends
 * the opposite of what's set. */
function EmailSwitch({ on, label, onText, offText }: { on: boolean; label: string; onText: string; offText: string }) {
  return (
    <button type="submit" role="switch" aria-checked={on} aria-label={label} className="flex min-h-11 items-center gap-2.5 font-semibold text-ink">
      <span className={`flex h-7 w-12 flex-none items-center rounded-full p-1 transition-colors ${on ? "bg-ink" : "bg-ink-soft/35"}`}>
        <span className={`h-5 w-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
      </span>
      {on ? onText : offText}
    </button>
  );
}

export default async function FavoritesPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const [t, tNav, tSearch, tAmenity] = await Promise.all([
    getTranslations("FavoritesPage"),
    getTranslations("SiteHeader"),
    getTranslations("SavedSearch"),
    getTranslations("Amenities"),
  ]);
  const { deleted } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const browse = (
    <div className="mt-5 flex flex-wrap gap-3">
      <Link href="/listings" className={buttonClass}>{tNav("homes")}</Link>
      <Link href="/cars" className={buttonClass}>{tNav("cars")}</Link>
      <Link href="/products" className={buttonClass}>{tNav("buySell")}</Link>
    </div>
  );

  if (!user) {
    return (
      <main className="flex-1">
        <div className="mx-auto max-w-[1600px] px-5 py-10 sm:px-8 lg:py-14">
          <h1 className="font-display text-[clamp(1.6rem,7vw,2.1rem)] font-bold tracking-tight text-ink">{t("heading")}</h1>
          <p className="mb-6 mt-3 max-w-[52ch] text-lg text-ink-soft">{t("signedOut")}</p>
          <Link href="/sign-in?next=/favorites" className="inline-flex min-h-11 items-center rounded-full bg-brass px-6 font-semibold text-paper hover:bg-brass-deep">
            {tNav("signIn")}
          </Link>
          {browse}
        </div>
      </main>
    );
  }

  const [{ listings, gone }, { data: searches }, { data: settings }] = await Promise.all([
    getFavoriteListings(user.id),
    supabase.from("saved_searches").select("id, kind, filters, emails").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("email_settings").select("favorite_updates").eq("user_id", user.id).maybeSingle(),
  ]);
  const alerts = (searches ?? []).flatMap((row) => (isSearchKind(row.kind) ? [{ ...row, kind: row.kind, filters: cleanFilters(row.kind, row.filters) }] : []));
  const updatesOn = settings?.favorite_updates === true;
  const anyEmails = updatesOn || alerts.some((alert) => alert.emails);
  const savedAds = listings.length + gone > 0;

  const groups = [
    { heading: tNav("homes"), items: listings.filter((listing) => listing.type === "rental") },
    { heading: tNav("cars"), items: listings.filter((listing) => listing.type === "car") },
    { heading: tNav("buySell"), items: listings.filter((listing) => listing.type === "product") },
  ].filter((group) => group.items.length > 0);

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-[1600px] px-5 py-10 sm:px-8 lg:py-14">
        <h1 className="font-display text-[clamp(1.6rem,7vw,2.1rem)] font-bold tracking-tight text-ink">{t("heading")}</h1>
        {deleted && (
          <p role="status" className="mt-4 rounded-2xl bg-olive/10 px-5 py-4 text-olive-deep">{t("deletedAll")}</p>
        )}

        {/* ---------- EMAIL ALERTS ---------- */}
        <section className="mt-8">
          <h2 className={h2}>{t("alertsHeading")}</h2>
          <p className="mt-1 max-w-[60ch] text-ink-soft">
            {alerts.length > 0 ? t("alertsBody", { email: user.email ?? "" }) : t("alertsEmpty")}
          </p>
          {alerts.length > 0 ? (
            <ul className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {alerts.map((alert) => {
                const name = describeSearch(alert.kind, alert.filters, tSearch as (key: string) => string, tAmenity as (key: string) => string);
                return (
                  <li key={alert.id} className={panel}>
                    <p className="text-lg font-semibold leading-snug text-ink">{name}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1">
                      <form action={setAlertEmails}>
                        <input type="hidden" name="id" value={alert.id} />
                        <input type="hidden" name="on" value={String(!alert.emails)} />
                        <EmailSwitch on={alert.emails} label={`${t("emails")}: ${name}`} onText={t("emailsOn")} offText={t("emailsOff")} />
                      </form>
                      <Link href={searchPath(alert.kind, alert.filters)} className="inline-flex min-h-11 items-center font-semibold text-brass hover:underline">
                        {t("seeMatches")}
                      </Link>
                      <form action={deleteAlert}>
                        <input type="hidden" name="id" value={alert.id} />
                        <button type="submit" aria-label={`${t("delete")}: ${name}`} className={quietButton}>{t("delete")}</button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            browse
          )}
        </section>

        {/* ---------- SAVED ADS ---------- */}
        <section className="mt-12">
          <h2 className={h2}>{t("savedHeading")}</h2>
          {!savedAds && <p className="mt-1 max-w-[52ch] text-ink-soft">{t("empty")}</p>}
          {savedAds && (
            <form action={setFavoriteUpdates} className={`${panel} mt-4 flex max-w-[720px] flex-wrap items-center justify-between gap-x-6 gap-y-2`}>
              <input type="hidden" name="on" value={String(!updatesOn)} />
              <span className="text-ink">{t("updatesLabel")}</span>
              <EmailSwitch on={updatesOn} label={t("updatesLabel")} onText={t("emailsOn")} offText={t("emailsOff")} />
            </form>
          )}
          {gone > 0 && (
            <form action={removeGoneFavorites} className="mt-4 flex flex-wrap items-center gap-x-4 text-ink-soft">
              {t("gone", { count: gone })}
              <button type="submit" className={quietButton}>{t("removeGone")}</button>
            </form>
          )}
          {groups.map((group) => (
            <div key={group.heading} className="mt-7">
              <h3 className="mb-4 font-display text-xl font-bold text-ink">{group.heading}</h3>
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
            </div>
          ))}
        </section>

        {/* ---------- EMAILS AND DATA ---------- */}
        <section className="mt-14 border-t border-canvas-deep pt-8">
          <h2 className={h2}>{t("dataHeading")}</h2>
          <p className="mt-1 max-w-[60ch] text-ink-soft">{t("dataBody")}</p>
          <div className="mt-4 flex flex-wrap items-start gap-3">
            {anyEmails && (
              <form action={stopAllEmails}>
                <button type="submit" className={buttonClass}>{t("stopAll")}</button>
              </form>
            )}
            <Link href="/my-listings" className={buttonClass}>{t("accountLink")}</Link>
            {(savedAds || alerts.length > 0) && (
              // Asks once more on the page itself, no pop-up.
              <details className="group">
                <summary className={`${buttonClass} cursor-pointer list-none text-rust [&::-webkit-details-marker]:hidden`}>{t("deleteAll")}</summary>
                <form action={deleteAllSaved} className="mt-3 max-w-[44ch] rounded-2xl border border-rust/30 bg-rust/5 p-5">
                  <p className="mb-3 text-ink">{t("deleteAllBody")}</p>
                  <button type="submit" className="min-h-11 rounded-full bg-rust px-5 font-semibold text-paper hover:bg-brass-deep">
                    {t("deleteAllConfirm")}
                  </button>
                </form>
              </details>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
