// src/lib/car-feed-import.ts
// The automatic car import (2026-12-27): downloads a dealer's car file from
// its fixed address and brings their ads in line with it, so nobody has to
// upload it by hand. For dealers set up in Admin → Dealers; run each night
// by /api/cron/import-cars and by "Import now" (both through runImport
// in dealers.ts).
//
// It does what the bulk upload page does (same checks in car-feed.ts,
// same saving in save-feed-car.ts): known stock numbers are updated, new
// ones become new ads. Always free: these dealers are billed directly.
//
// What the page doesn't do:
// - A live ad whose car is no longer in the file is archived. If the car
//   comes back it goes live again with the time it had left.
// - An ad whose car is still in the file gets another 30 days before it
//   runs out, so unsold cars stay up (Charlie's side, 2026-12-27).

import type { SupabaseClient } from "@supabase/supabase-js";
import { createTranslator } from "next-intl";
import { checkFeedFile } from "@/lib/car-feed";
import type { FeedReaderOptions } from "@/lib/dealerteam-feed";
import { locatePlace } from "@/lib/geocode";
import { extendExpiry } from "@/lib/listing-expiry";
import { safeFetch } from "@/lib/safe-fetch";
import { saveFeedCar } from "@/lib/save-feed-car";
import en from "../../messages/en.json";

/** The upload page's own words for what's wrong with a car, in English like
 * the rest of Admin, where the result is shown. */
const problemText = createTranslator({ locale: "en", messages: en, namespace: "BulkCarUpload.problems" });

/** As for a linked file on the upload page (bulk/actions.ts): the
 * DealerTeam export was 52 MB on 2026-12-22. */
const MAX_BYTES = 100 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 100_000;
/** Don't archive more than half of the live cars in one run (once it's
 * more than a handful): that looks like a broken or cut-off file. */
const MAX_REMOVED_SHARE = 0.5;
const ALWAYS_REMOVABLE = 5;
/** Renew this long before an ad runs out. More than the 3 days at which
 * expire-listings emails a warning, so the dealer isn't told to renew an
 * ad that renews itself. */
const RENEW_BEFORE_MS = 5 * 24 * 60 * 60 * 1000;

/** Shown to the admin on the dealer's page. */
const DOWNLOAD_ERRORS: Record<string, string> = {
  badLink: "The link isn't a full https:// address.",
  notReached: "The file couldn't be downloaded. Open the link yourself to check that it still works.",
  tooBig: "The file is bigger than 100 MB.",
};

export type ImportResult =
  | { ok: false; error: string }
  | {
      ok: true;
      carsInFile: number;
      created: number;
      updated: number;
      restored: number;
      /** Given another 30 days. */
      renewed: number;
      removed: number;
      /** Cars that would have been archived but weren't; see MAX_REMOVED_SHARE. */
      removalHeldBack: number;
      notReached: number;
      failed: string[];
      invalid: { id: string | null; problems: string[] }[];
    };

type FeedListing = {
  id: string;
  feed_id: string;
  city: string | null;
  status: string;
  expires_at: string | null;
  feed_removed_at: string | null;
};

/** Every ad of this account that came from a file, by stock number. Read
 * in pages: Supabase returns at most 1,000 rows at a time, and sold cars
 * stay in the table. */
async function feedListings(admin: SupabaseClient, ownerId: string): Promise<Map<string, FeedListing>> {
  const found = new Map<string, FeedListing>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("listings")
      .select("id, feed_id, city, status, expires_at, feed_removed_at")
      .eq("owner_id", ownerId)
      .eq("type", "car")
      .not("feed_id", "is", null)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`Reading the existing cars failed: ${error.message}`);
    for (const row of data as FeedListing[]) found.set(row.feed_id, row);
    if (data.length < 1000) return found;
  }
}

/** A car this import archived is in the file again. Going live makes the
 * database set a fresh 30 days (set_listing_expires_at), so the old end
 * date is put back afterwards. */
async function restore(admin: SupabaseClient, listing: FeedListing): Promise<boolean> {
  const timeLeft = listing.expires_at !== null && new Date(listing.expires_at).getTime() > Date.now();
  const { error } = await admin
    .from("listings")
    .update({ status: timeLeft ? "active" : "expired", feed_removed_at: null })
    .eq("id", listing.id);
  if (error) throw new Error(`Restoring ${listing.feed_id} failed: ${error.message}`);
  if (!timeLeft) return false;
  const { error: dateError } = await admin
    .from("listings")
    .update({ expires_at: listing.expires_at })
    .eq("id", listing.id);
  if (dateError) throw new Error(`Restoring ${listing.feed_id} failed: ${dateError.message}`);
  return true;
}

/** Puts new and moved cars on the map. The dealer's cars stand in a few towns, so
 * each town is looked up once and shared by its cars. Anything missed is
 * caught by the expire-listings job. */
async function locateCars(admin: SupabaseClient, ownerId: string, stopAt: number): Promise<void> {
  const { data } = await admin
    .from("listings")
    .select("id, city, base")
    .eq("owner_id", ownerId)
    .eq("type", "car")
    .eq("status", "active")
    .not("feed_id", "is", null)
    .is("located_at", null);
  const towns = new Map<string, string[]>();
  for (const row of data ?? []) {
    const key = `${row.city}|${row.base}`;
    towns.set(key, [...(towns.get(key) ?? []), row.id as string]);
  }
  for (const [first, ...others] of towns.values()) {
    if (Date.now() > stopAt) return;
    await locatePlace(admin, "listings", first);
    if (others.length === 0) continue;
    const { data: place } = await admin
      .from("listings")
      .select("latitude, longitude, located_at")
      .eq("id", first)
      .maybeSingle();
    if (place?.located_at) await admin.from("listings").update(place).in("id", others);
  }
}

/** No new car is started after `stopAt` (one car's 20 photos can take over
 * a minute); cars not reached are left for the next run. `options`: the
 * dealer's reader settings (dealers.feed_options, 2026-12-30). */
export async function importCarFeed(
  admin: SupabaseClient,
  feedUrl: string,
  ownerId: string,
  stopAt: number,
  options: FeedReaderOptions = {},
): Promise<ImportResult> {
  const download = await safeFetch(feedUrl.trim(), MAX_BYTES, DOWNLOAD_TIMEOUT_MS);
  if ("failed" in download) return { ok: false, error: DOWNLOAD_ERRORS[download.failed] ?? "The file couldn't be downloaded." };
  const file = checkFeedFile(new TextDecoder().decode(download.bytes), options);
  // Nothing is archived for an unreadable or empty file.
  if (file.fileProblem) return { ok: false, error: "The link opened, but what's there isn't a car file Milhaus can read, or it has no cars in it." };

  const existing = await feedListings(admin, ownerId);
  // Known cars first: they're quick, and a wrong price matters more than
  // a new car appearing a day later.
  const ready = file.rows
    .flatMap((row) => (row.car ? [row.car] : []))
    .sort((a, b) => Number(existing.has(b.feedId)) - Number(existing.has(a.feedId)));

  let created = 0;
  let updated = 0;
  let restored = 0;
  let notReached = 0;
  const failed: string[] = [];

  for (const car of ready) {
    if (Date.now() > stopAt) {
      notReached += 1;
      continue;
    }
    // One bad car mustn't stop the rest.
    try {
      const saved = await saveFeedCar(admin, ownerId, car, { locate: false, free: true });
      if (saved.outcome === "failed") {
        failed.push(car.feedId);
        continue;
      }
      if (saved.outcome === "created") created += 1;
      else updated += 1;
      const before = existing.get(car.feedId);
      // Moved to another lot: look its place up again.
      if (before && before.city !== car.city) {
        await admin.from("listings").update({ located_at: null }).eq("id", before.id);
      }
      if (before?.feed_removed_at && before.status === "archived" && (await restore(admin, before))) restored += 1;
    } catch (error) {
      console.error(`import-cars: ${car.feedId}:`, error);
      failed.push(car.feedId);
    }
  }

  // Compared with every stock number in the file, including cars with a
  // mistake in them: those are still for sale. Not so a car under the
  // minimum price: its ad comes down until the dealer gives a real price.
  const inFile = new Set(
    file.rows.filter((row) => !row.problems.some((p) => p.key === "priceTooLow")).map((row) => row.id),
  );
  const live = [...existing.values()].filter((listing) => listing.status === "active");
  const gone = live.filter((listing) => !inFile.has(listing.feed_id));
  const suspicious = gone.length > ALWAYS_REMOVABLE && gone.length > live.length * MAX_REMOVED_SHARE;
  let removed = 0;
  if (!suspicious) {
    for (const listing of gone) {
      const { error } = await admin
        .from("listings")
        .update({ status: "archived", feed_removed_at: new Date().toISOString() })
        .eq("id", listing.id)
        .eq("status", "active");
      if (error) failed.push(listing.feed_id);
      else removed += 1;
    }
  }

  let renewed = 0;
  const renewBy = Date.now() + RENEW_BEFORE_MS;
  // Read again: cars may have been archived or restored above.
  const due = [...(await feedListings(admin, ownerId)).values()].filter(
    (listing) =>
      inFile.has(listing.feed_id) &&
      (listing.status === "expired" ||
        (listing.status === "active" && listing.expires_at !== null && new Date(listing.expires_at).getTime() < renewBy)),
  );
  for (const listing of due) {
    try {
      await extendExpiry(admin as Parameters<typeof extendExpiry>[0], [listing.id]);
      renewed += 1;
    } catch (error) {
      console.error(`import-cars: renewing ${listing.feed_id}:`, error);
      failed.push(listing.feed_id);
    }
  }

  await locateCars(admin, ownerId, stopAt + 20_000);

  return {
    ok: true,
    carsInFile: file.rows.length,
    created,
    updated,
    restored,
    renewed,
    removed,
    removalHeldBack: suspicious ? gone.length : 0,
    notReached,
    failed,
    invalid: file.rows
      .filter((row) => !row.car)
      .map((row) => ({ id: row.id, problems: row.problems.map((p) => problemText(p.key as Parameters<typeof problemText>[0], p.values ?? {})) })),
  };
}
