// src/lib/car-feed-import.ts
// The automatic car import (2026-12-27): once a day the site downloads
// the dealer's car file from its fixed address, so nobody has to upload
// it by hand. Run by /api/cron/import-cars.
//
// It does what the bulk upload page does (same checks in car-feed.ts,
// same saving in save-feed-car.ts): known stock numbers are updated, new
// ones become new ads. The posting price applies here too: while posting
// a car costs something, a new car waits in the dealer account's cart
// until it's paid for.
//
// What the page doesn't do: a live ad whose car is no longer in the file
// is archived. If the car comes back it goes live again with the time it
// had left.
//
// Unsold cars renew themselves (Charlie's side, 2026-12-27): while posting
// cars is free (price 0 or a running promotion), an ad whose car is still
// in the file gets another 30 days before it runs out. Once cars have a
// price this stops by itself, since renewing costs the posting fee: ads
// then expire and are renewed from My Listings like any other.
//
// Set up with two environment variables: CAR_FEED_URL (the file) and
// CAR_FEED_OWNER_EMAIL (the sign-in email of the account the ads belong
// to; it must be the one used for the manual uploads, or every car would
// be posted twice).

import type { SupabaseClient } from "@supabase/supabase-js";
import { checkFeedFile } from "@/lib/car-feed";
import { locatePlace } from "@/lib/geocode";
import { getPostingPrice } from "@/lib/listing-prices";
import { extendExpiry } from "@/lib/listing-expiry";
import { safeFetch } from "@/lib/safe-fetch";
import { saveFeedCar } from "@/lib/save-feed-car";

/** As for a linked file on the upload page (bulk/actions.ts): the
 * DealerTeam export was 52 MB on 2026-12-22. */
const MAX_BYTES = 100 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 100_000;
/** No new car is started after this long; the job's limit is 300 s
 * (route.ts) and one car's 20 photos can take over a minute. Cars not
 * reached are picked up by the next run. */
const STOP_AFTER_MS = 200_000;
/** Don't archive more than half of the live cars in one run (once it's
 * more than a handful): that looks like a broken or cut-off file. */
const MAX_REMOVED_SHARE = 0.5;
const ALWAYS_REMOVABLE = 5;
/** Renew this long before an ad runs out. More than the 3 days at which
 * expire-listings emails a warning, so the dealer isn't told to renew an
 * ad that renews itself. */
const RENEW_BEFORE_MS = 5 * 24 * 60 * 60 * 1000;

export type ImportResult =
  | { ok: false; error: string }
  | {
      ok: true;
      carsInFile: number;
      created: number;
      updated: number;
      waitingForPayment: number;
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

async function findUserId(admin: SupabaseClient, email: string): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Looking up the dealer account failed: ${error.message}`);
    const user = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (user) return user.id;
    if (data.users.length < 1000) return null;
  }
}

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

export async function importCarFeed(admin: SupabaseClient, feedUrl: string, ownerEmail: string): Promise<ImportResult> {
  const startedAt = Date.now();
  const stopAt = startedAt + STOP_AFTER_MS;

  const ownerId = await findUserId(admin, ownerEmail);
  if (!ownerId) return { ok: false, error: "No account has the email in CAR_FEED_OWNER_EMAIL." };

  const download = await safeFetch(feedUrl.trim(), MAX_BYTES, DOWNLOAD_TIMEOUT_MS);
  if ("failed" in download) return { ok: false, error: `Downloading the car file failed: ${download.failed}` };
  const file = checkFeedFile(new TextDecoder().decode(download.bytes));
  // Nothing is archived for an unreadable or empty file.
  if (file.fileProblem) return { ok: false, error: `The car file can't be used: ${file.fileProblem.key}` };

  const existing = await feedListings(admin, ownerId);
  // Known cars first: they're quick, and a wrong price matters more than
  // a new car appearing a day later.
  const ready = file.rows
    .flatMap((row) => (row.car ? [row.car] : []))
    .sort((a, b) => Number(existing.has(b.feedId)) - Number(existing.has(a.feedId)));

  let created = 0;
  let updated = 0;
  let waitingForPayment = 0;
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
      const saved = await saveFeedCar(admin, ownerId, car, { locate: false });
      if (saved.outcome === "failed") {
        failed.push(car.feedId);
        continue;
      }
      if (saved.outcome === "created") created += 1;
      else updated += 1;
      if (saved.needsPayment) waitingForPayment += 1;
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
  // mistake in them: those are still for sale.
  const inFile = new Set(file.rows.map((row) => row.id));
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
  if ((await getPostingPrice("car")) === null) {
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
  }

  await locateCars(admin, ownerId, stopAt + 20_000);

  return {
    ok: true,
    carsInFile: file.rows.length,
    created,
    updated,
    waitingForPayment,
    restored,
    renewed,
    removed,
    removalHeldBack: suspicious ? gone.length : 0,
    notReached,
    failed,
    invalid: file.rows
      .filter((row) => !row.car)
      .map((row) => ({ id: row.id, problems: row.problems.map((p) => [p.key, ...Object.values(p.values ?? {})].join(": ")) })),
  };
}
