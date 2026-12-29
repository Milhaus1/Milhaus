// src/lib/alerts.ts
// The daily alert emails (the owner's side, 2026-12-29), run by
// /api/cron/email-alerts. At most one email per person a day, and only
// when something is new:
//
// - Saved searches: ads that match now and weren't in seen_ids. That also
//   catches an ad whose price came down into someone's range.
// - Favorites, for people who switched that on: a lower price than at the
//   last check, or an ad that's no longer online.
//
// Emails go only to the address someone signs in with, once confirmed:
// nobody can sign up somebody else's.
//
// What was sent is only marked as seen after Resend has accepted the
// email, so a failed one is tried again. Each person is claimed first
// (checked_on), so two runs at once can't both write to them.

import { alertEmail, type AlertContent } from "@/lib/alert-email";
import { trySendEmail } from "@/lib/email";
import { eventDay } from "@/lib/event-times";
import { LISTING_SELECT, mapRow } from "@/lib/listings";
import { cleanFilters, isSearchKind, matchesSearch } from "@/lib/saved-search";
import { SITE_URL } from "@/lib/site-url";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Listing } from "@/lib/types";
import { TRADER } from "@/lib/withdrawal-notice";

type Admin = ReturnType<typeof createAdminClient>;

/** Resend's free plan stops at 100 emails a day for the whole site, sign-up
 * and contact emails included. Whoever doesn't fit is first in line the
 * next day. Raise ALERT_EMAILS_PER_DAY in Vercel on a paid plan. */
export function alertsPerDay(): number {
  const set = Number(process.env.ALERT_EMAILS_PER_DAY);
  return Number.isInteger(set) && set > 0 ? set : 80;
}

/** Every row, in pages: the database hands out 1,000 at a time. */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

type SearchRow = { id: string; user_id: string; kind: string; filters: unknown; seen_ids: string[] };
type SettingsRow = { user_id: string; favorite_updates: boolean; language: string; unsubscribe_token: string; checked_on: string | null };
type FavoriteRow = {
  listing_id: string;
  seen_price: number | string | null;
  seen_active: boolean | null;
  listings: { title: string; status: string; price_eur_month: number | string };
};

export async function sendAlerts(admin: Admin, stopAt: number) {
  const today = eventDay(new Date());
  const result = { people: 0, sent: 0, failed: 0, leftForTomorrow: 0, problem: null as string | null };

  const { error: quietError } = await admin.rpc("refresh_quiet_favorites");
  if (quietError) throw new Error(quietError.message);

  const [searches, settings, { count: sentToday, error: countError }] = await Promise.all([
    allRows<SearchRow>((from, to) =>
      admin.from("saved_searches").select("id, user_id, kind, filters, seen_ids").eq("emails", true).order("created_at").order("id").range(from, to),
    ),
    allRows<SettingsRow>((from, to) =>
      admin
        .from("email_settings")
        .select("user_id, favorite_updates, language, unsubscribe_token, checked_on")
        .or(`checked_on.is.null,checked_on.lt.${today}`)
        .order("checked_on", { nullsFirst: true })
        .order("user_id")
        .range(from, to),
    ),
    admin.from("email_settings").select("user_id", { count: "exact", head: true }).eq("sent_on", today),
  ]);
  if (countError) throw new Error(countError.message);
  const searchesOf = Map.groupBy(searches, (search) => search.user_id);
  const people = settings.filter((person) => person.favorite_updates || searchesOf.has(person.user_id));
  if (people.length === 0) return result;

  const live = (
    await allRows<Record<string, unknown>>((from, to) =>
      admin.from("listings").select(LISTING_SELECT).eq("status", "active").order("created_at", { ascending: false }).order("id").range(from, to),
    )
  ).map(mapRow);
  const liveById = new Map(live.map((listing) => [listing.id, listing]));
  let room = alertsPerDay() - (sentToday ?? 0);

  for (const [index, person] of people.entries()) {
    if (room <= 0 || Date.now() > stopAt) {
      result.leftForTomorrow = people.length - index;
      break;
    }
    // Only if nobody has changed it since it was read: of two runs at once
    // one gets the person, the other moves on.
    const claim = admin.from("email_settings").update({ checked_on: today }).eq("user_id", person.user_id);
    const { data: claimed, error: claimError } = await (
      person.checked_on === null ? claim.is("checked_on", null) : claim.eq("checked_on", person.checked_on)
    ).select("user_id, checked_on");
    if (claimError) throw new Error(claimError.message);
    if (claimed.length === 0) continue;
    result.people += 1;

    try {
      const outcome = await alertOne(admin, person, searchesOf.get(person.user_id) ?? [], live, liveById, today);
      if (outcome === "sent") {
        result.sent += 1;
        room -= 1;
        // Resend takes a limited number of requests a second.
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    } catch (error) {
      result.failed += 1;
      result.problem = error instanceof Error ? error.message : String(error);
      // Not today's fault of this person: a later run tries again.
      await admin.from("email_settings").update({ checked_on: person.checked_on }).eq("user_id", person.user_id);
      if (error instanceof StopSending) break;
    }
  }
  return result;
}

/** Nothing more will go out right now: no email settings, or Resend's
 * limit is reached. */
class StopSending extends Error {}

async function alertOne(
  admin: Admin,
  person: SettingsRow,
  searches: SearchRow[],
  live: Listing[],
  liveById: Map<string, Listing>,
  today: string,
): Promise<"nothing" | "sent"> {
  const content: AlertContent = { searches: [], drops: [], gone: [] };
  const shown = new Set<string>();
  const seenAfter = new Map<string, string[]>();

  for (const search of searches) {
    if (!isSearchKind(search.kind)) continue;
    const { kind } = search;
    const filters = cleanFilters(kind, search.filters);
    const seen = new Set(search.seen_ids);
    // Not someone's own ads.
    const fresh = live.filter((listing) => !seen.has(listing.id) && listing.ownerId !== person.user_id && matchesSearch(listing, kind, filters));
    if (fresh.length === 0) continue;
    seenAfter.set(search.id, [...search.seen_ids, ...fresh.map((listing) => listing.id)].slice(-3000));
    // An ad that fits two searches is shown under the first.
    const listings = fresh.filter((listing) => !shown.has(listing.id));
    for (const listing of listings) shown.add(listing.id);
    if (listings.length > 0) content.searches.push({ id: search.id, kind, filters, listings });
  }

  const favoriteChanges: { listing_id: string; seen_price: number; seen_active: boolean }[] = [];
  if (person.favorite_updates) {
    const { data, error } = await admin
      .from("favorites")
      .select("listing_id, seen_price, seen_active, listings!inner(title, status, price_eur_month)")
      .eq("user_id", person.user_id)
      .limit(1000);
    if (error) throw new Error(error.message);
    for (const favorite of (data ?? []) as unknown as FavoriteRow[]) {
      const price = Number(favorite.listings.price_eur_month);
      const active = favorite.listings.status === "active";
      const before = favorite.seen_price === null ? null : Number(favorite.seen_price);
      if (before === price && favorite.seen_active === active) continue;
      favoriteChanges.push({ listing_id: favorite.listing_id, seen_price: price, seen_active: active });
      const listing = liveById.get(favorite.listing_id);
      // €0 and €1 mean "Price on request", not a bargain.
      if (listing && active && before !== null && price < before && price > 1) content.drops.push({ listing, before });
      else if (favorite.seen_active && !active) content.gone.push({ title: favorite.listings.title });
    }
  }

  const anything = content.searches.length + content.drops.length + content.gone.length > 0;
  if (anything) {
    const { data, error } = await admin.auth.admin.getUserById(person.user_id);
    if (error) throw new Error(error.message);
    if (!data.user?.email || !data.user.email_confirmed_at) return "nothing";

    const { subject, html, text } = await alertEmail(content, person.language === "de" ? "de" : "en", person.unsubscribe_token);

    // They may have stopped emails since this run began.
    if (!(await stillWanted(admin, person.user_id, content))) return "nothing";

    const sent = await trySendEmail({
      to: data.user.email,
      subject,
      html,
      text,
      replyTo: TRADER.email,
      // Gmail's and Yahoo's own "Unsubscribe" button next to the sender.
      headers: {
        "List-Unsubscribe": `<${SITE_URL}/api/unsubscribe?t=${person.unsubscribe_token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      // If our answer from Resend got lost, asking again won't send twice.
      idempotencyKey: `alert-${person.user_id}-${today}`,
    });
    if (!sent.ok) {
      throw sent.status === undefined || sent.status === 401 || sent.status === 403 || sent.status === 429
        ? new StopSending(sent.reason)
        : new Error(sent.reason);
    }
    await write(admin.from("email_settings").update({ sent_on: today }).eq("user_id", person.user_id));
  }

  for (const [id, seen_ids] of seenAfter) await write(admin.from("saved_searches").update({ seen_ids }).eq("id", id));
  for (const { listing_id, ...seen } of favoriteChanges) {
    await write(admin.from("favorites").update(seen).eq("user_id", person.user_id).eq("listing_id", listing_id));
  }
  return anything ? "sent" : "nothing";
}

/** After an email has gone out, not remembering what was in it would send
 * the same again, so a failed write is tried once more before giving up. */
async function write(update: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await update;
  if (!error) return;
  const again = await update;
  if (again.error) throw new Error(again.error.message);
}

async function stillWanted(admin: Admin, userId: string, content: AlertContent): Promise<boolean> {
  const [{ data: settings }, { data: on }] = await Promise.all([
    admin.from("email_settings").select("favorite_updates").eq("user_id", userId).maybeSingle(),
    admin.from("saved_searches").select("id").eq("user_id", userId).eq("emails", true),
  ]);
  const ids = new Set((on ?? []).map((row) => row.id as string));
  return content.searches.every((search) => ids.has(search.id)) && (content.drops.length + content.gone.length === 0 || settings?.favorite_updates === true);
}

/** Every alert email off for the person this secret belongs to. Saved ads
 * and searches stay. False when the secret isn't one of ours. */
export async function stopAllAlerts(admin: Admin, token: string): Promise<boolean> {
  const userId = await personOf(admin, token);
  if (!userId) return false;
  await switchAllOff(admin, userId);
  return true;
}

export async function switchAllOff(admin: Admin, userId: string) {
  const [first, second] = await Promise.all([
    admin.from("saved_searches").update({ emails: false }).eq("user_id", userId),
    admin.from("email_settings").update({ favorite_updates: false }).eq("user_id", userId),
  ]);
  const error = first.error ?? second.error;
  if (error) throw new Error(error.message);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Whose unsubscribe link this is, or null. */
export async function personOf(admin: Admin, token: unknown): Promise<string | null> {
  if (!isUuid(token)) return null;
  const { data, error } = await admin.from("email_settings").select("user_id").eq("unsubscribe_token", token).maybeSingle();
  // An error must not look like "not our link": they'd think it worked or
  // give up, while the emails go on.
  if (error) throw new Error(error.message);
  return (data?.user_id as string | undefined) ?? null;
}
