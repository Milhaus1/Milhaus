// src/app/[locale]/post-car/bulk/actions.ts
// Saves one car from a dealer's JSON upload (bulk upload, Terry
// 2026-12-07). The page calls saveBulkCar once per car, so it can show
// progress ("Saving 4 of 12…") and no single request has to copy hundreds
// of photos. When the dealer also added photos from their computer for
// that car, the page uploads them next (signed upload slots, as on the
// single-car form) and calls attachBulkPhotos.
//
// - A stock number this account hasn't uploaded before → a new ad. With
//   a posting price it's saved as a draft and put in the cart (one line
//   per car — "each ad is a separate charge"); /cart's Stripe checkout
//   then publishes them all, as for a single car. Free → live once its
//   photos are in.
// - A stock number already uploaded → that ad is updated, at no charge
//   (a dealer fixing a price shouldn't pay again). Its status and 30 days
//   are left alone; an expired one is renewed from My Listings as usual.
//
// Photos: those copied from the file's links are stored as "feed-…" and
// replaced when the file's links change; those added from the computer
// ("photo-…") are replaced only when new ones are added for that car.
// Link copies come first, then the computer's, 20 at most.
//
// Price: the normal car posting price, or free while Admin → Promotion
// covers cars. Unlike the single-car form, ticking "I'm an individual"
// doesn't make a bulk upload free: whoever posts cars by the dozen is a
// dealer, and Terry set each ad as a separate charge.
//
// The car is checked again here (src/lib/car-feed.ts) — the browser's
// check can be skipped. Writes use the service-role client, after the
// signed-in check, with owner_id always the caller. The saving itself is
// in src/lib/save-feed-car.ts, shared with the daily automatic import
// (src/lib/car-feed-import.ts, 2026-12-27).

"use server";

import { MAX_FEED_PHOTOS, checkFeedCar } from "@/lib/car-feed";
import { type FeedReaderOptions, convertDealerTeam, isDealerTeamExport, looksLikeDealerTeam } from "@/lib/dealerteam-feed";
import { isFeedCopy, removeStoredPhotos } from "@/lib/feed-photos";
import { safeFetch } from "@/lib/safe-fetch";
import { type SavedFeedCar, saveFeedCar } from "@/lib/save-feed-car";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type BulkCarResult =
  | SavedFeedCar
  | { outcome: "failed"; reason: "signedOut" | "notConfirmed" | "invalid" | "saveFailed" };

async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/** The account the cars go to: the signed-in user's own, or, when an admin
 * uploads for a dealer from Admin → Dealers (2026-12-28), that dealer's. */
async function targetAccount(dealerId: string | undefined): Promise<string | null> {
  const userId = await signedInUserId();
  if (!userId || !dealerId) return userId;
  const supabase = await createClient();
  // Row Level Security shows this row to admins only.
  const { data } = await supabase.from("dealers").select("id").eq("id", dealerId).maybeSingle();
  return data ? dealerId : null;
}

/** `photosToFollow`: the page will upload photos from the dealer's
 * computer for this car next — a free new car then waits (pending_review,
 * unseen) and goes live in attachBulkPhotos, so it never shows without
 * them. */
export async function saveBulkCar(
  rawCar: unknown,
  rightsConfirmed: boolean,
  photosToFollow = false,
  dealerId?: string,
  /** Their answer to the social media note (Terms 12.3). */
  socialOk = false,
): Promise<BulkCarResult> {
  const userId = await targetAccount(dealerId);
  if (!userId) return { outcome: "failed", reason: "signedOut" };
  if (!rightsConfirmed) return { outcome: "failed", reason: "notConfirmed" };

  const { car } = checkFeedCar(rawCar, 1);
  if (!car) return { outcome: "failed", reason: "invalid" };

  // Shared with the daily automatic import (2026-12-27).
  const admin = createAdminClient();
  const saved = await saveFeedCar(admin, userId, car, { photosToFollow, free: Boolean(dealerId) });
  if (!dealerId && saved.outcome !== "failed") {
    await admin.from("listings").update({ social_ok: socialOk, social_ok_at: new Date().toISOString() }).eq("id", saved.listingId);
  }
  // A dealer without a link has no nightly import to renew their cars, so
  // each upload gives the cars in it 30 days.
  if (dealerId && saved.outcome === "updated") {
    const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await admin.from("listings").update({ expires_at: in30Days }).eq("id", saved.listingId).eq("status", "active");
    await admin.from("listings").update({ status: "active" }).eq("id", saved.listingId).eq("status", "expired");
  }
  return saved;
}

/** After the page has uploaded the dealer's own photos for one car (into
 * that listing's folder, via createListingPhotoUploads): they replace the
 * car's previous computer photos and follow the link copies. A free new
 * car held back for its photos goes live here. Only the car's own poster
 * may call it, and only addresses inside its own folder are accepted. */
export async function attachBulkPhotos(listingId: string, uploadedUrls: string[], dealerId?: string): Promise<boolean> {
  const userId = await targetAccount(dealerId);
  if (!userId) return false;

  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("listings")
    .select("id, owner_id, status, photos")
    .eq("id", listingId)
    .maybeSingle();
  if (!listing || listing.owner_id !== userId) return false;

  const folder = admin.storage.from("listing-photos").getPublicUrl(`${listingId}/`).data.publicUrl;
  const uploaded = uploadedUrls.filter((url) => url.startsWith(folder) && !isFeedCopy(url));
  const current = (listing.photos as string[]) ?? [];
  const copies = current.filter(isFeedCopy);
  const replaced = current.filter((url) => !isFeedCopy(url) && !uploaded.includes(url));

  const { error } = await admin
    .from("listings")
    .update({
      photos: [...copies, ...uploaded].slice(0, MAX_FEED_PHOTOS),
      ...(listing.status === "pending_review" ? { status: "active" } : {}),
    })
    .eq("id", listingId);
  if (error) return false;
  await removeStoredPhotos(admin, listingId, replaced);
  return true;
}

/** Most a linked car file may weigh. 500 cars with long descriptions and
 * 20 photo links each come to a few MB; 20 MB leaves plenty of room. */
const MAX_FEED_LINK_BYTES = 20 * 1024 * 1024;
/** A DealerTeam stock export is far bigger: the whole inventory, sold
 * cars included, with every technical field — 52 MB for The Used Car
 * Guys on 2026-12-22. It's converted here, so only the small Milhaus
 * file goes back to the browser. */
const MAX_DEALERTEAM_LINK_BYTES = 100 * 1024 * 1024;
/** Inside the page's 120-second limit (maxDuration in page.tsx). From
 * Vercel's London servers the 52 MB file should take seconds; on a home
 * connection it took ~2 minutes, so testing locally may need longer. */
const FEED_LINK_TIMEOUT_MS = 100000;

export type FeedLinkResult =
  | { ok: true; text: string }
  | { ok: false; reason: "signedOut" | "badLink" | "notReached" | "tooBig" };

/** The "paste a link" box (Terry, 2026-12-19: Charlie got Michelle's cars
 * as a link to a JSON file, not as a file). The server downloads it —
 * a browser can't read most other sites' files directly — through the
 * same guarded fetch as the photos (src/lib/safe-fetch.ts), and hands
 * the text back to the page, which checks it exactly like a chosen or
 * pasted file. A DealerTeam export (2026-12-22) is converted to the
 * Milhaus format first (src/lib/dealerteam-feed.ts). Nothing is saved
 * here. Signed-in users only, so the site can't be used as an open
 * downloader. */
// `options`: the dealer's reader settings when an admin uploads for them
// (2026-12-30). Only which cars are read; nothing to protect.
export async function fetchFeedLink(link: string, options: FeedReaderOptions = {}): Promise<FeedLinkResult> {
  if (!(await signedInUserId())) return { ok: false, reason: "signedOut" };
  const result = await safeFetch(link.trim(), MAX_DEALERTEAM_LINK_BYTES, FEED_LINK_TIMEOUT_MS);
  if ("failed" in result) return { ok: false, reason: result.failed };
  const text = new TextDecoder().decode(result.bytes);
  if (looksLikeDealerTeam(text)) {
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Not valid JSON after all: let the page show its usual message.
    }
    if (isDealerTeamExport(parsed)) return { ok: true, text: JSON.stringify(convertDealerTeam(parsed, options)) };
  }
  if (result.bytes.byteLength > MAX_FEED_LINK_BYTES) return { ok: false, reason: "tooBig" };
  return { ok: true, text };
}
