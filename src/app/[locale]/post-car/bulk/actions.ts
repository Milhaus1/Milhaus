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
// signed-in check, with owner_id always the caller.

"use server";

import { MAX_FEED_PHOTOS, checkFeedCar } from "@/lib/car-feed";
import { convertDealerTeam, isDealerTeamExport, looksLikeDealerTeam } from "@/lib/dealerteam-feed";
import { copyFeedPhotos, isFeedCopy, removeStoredPhotos } from "@/lib/feed-photos";
import { locateLater } from "@/lib/geocode";
import { getPostingPrice } from "@/lib/listing-prices";
import { safeFetch } from "@/lib/safe-fetch";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type BulkCarResult =
  | {
      outcome: "created" | "updated";
      listingId: string;
      needsPayment: boolean;
      photosCopied: number;
      photosGiven: number;
    }
  | { outcome: "failed"; reason: "signedOut" | "notConfirmed" | "invalid" | "saveFailed" };

async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/** `photosToFollow`: the page will upload photos from the dealer's
 * computer for this car next — a free new car then waits (pending_review,
 * unseen) and goes live in attachBulkPhotos, so it never shows without
 * them. */
export async function saveBulkCar(
  rawCar: unknown,
  rightsConfirmed: boolean,
  photosToFollow = false,
): Promise<BulkCarResult> {
  const userId = await signedInUserId();
  if (!userId) return { outcome: "failed", reason: "signedOut" };
  if (!rightsConfirmed) return { outcome: "failed", reason: "notConfirmed" };

  const { car } = checkFeedCar(rawCar, 1);
  if (!car) return { outcome: "failed", reason: "invalid" };

  const admin = createAdminClient();
  const listingFields = {
    title: car.title,
    description: car.description,
    features_text: car.featuresText,
    good_to_know: car.goodToKnow,
    city: car.city,
    base: car.bases[0] ?? null,
    bases: car.bases.length > 1 ? car.bases : null,
    price_eur_month: car.price,
  };
  const detailFields = {
    make: car.make,
    model: car.model,
    year: car.year,
    mileage_km: car.mileageKm,
    mileage_unit: car.mileageUnit,
    transmission: car.transmission,
    us_spec: car.usSpec,
    body_type: car.bodyType,
    condition: car.condition,
    packages: car.packages,
    original_price: car.originalPrice,
    out_the_door_price: car.outTheDoorPrice,
  };

  const { data: existing } = await admin
    .from("listings")
    .select("id, status, photos, feed_photo_urls")
    .eq("owner_id", userId)
    .eq("feed_id", car.feedId)
    .eq("type", "car")
    .maybeSingle();

  if (existing) {
    const { error } = await admin.from("listings").update(listingFields).eq("id", existing.id);
    const { error: detailsError } = await admin.from("car_details").update(detailFields).eq("listing_id", existing.id);
    if (error || detailsError) return { outcome: "failed", reason: "saveFailed" };

    // Re-copy link photos only when the file's list changed — copying 20
    // photos for every car on every re-upload would be slow for nothing.
    // Photos added from the computer are kept.
    const current = (existing.photos as string[]) ?? [];
    let photosCopied = current.filter(isFeedCopy).length;
    const previous = (existing.feed_photo_urls as string[]) ?? [];
    if (previous.join("\n") !== car.photos.join("\n")) {
      const copies = await copyFeedPhotos(admin, existing.id, car.photos);
      const own = current.filter((url) => !isFeedCopy(url));
      await admin
        .from("listings")
        .update({ photos: [...copies, ...own].slice(0, MAX_FEED_PHOTOS), feed_photo_urls: car.photos })
        .eq("id", existing.id);
      await removeStoredPhotos(admin, existing.id, current.filter(isFeedCopy));
      photosCopied = copies.length;
    }

    // Still a draft — uploaded before but never paid for. Put it back in
    // the cart if its line was removed (or publish it, if posting is
    // free now), so it can't sit unseen forever.
    let needsPayment = false;
    if (existing.status === "draft") {
      const price = await getPostingPrice("car");
      if (price === null) {
        await admin.from("listings").update({ status: "active" }).eq("id", existing.id);
      } else {
        needsPayment = true;
        const { data: inCart } = await admin.from("cart_items").select("id").eq("listing_id", existing.id).maybeSingle();
        if (!inCart) await admin.from("cart_items").insert({ user_id: userId, listing_id: existing.id, price_eur: price });
      }
    }
    locateLater("listings", existing.id);
    return { outcome: "updated", listingId: existing.id, needsPayment, photosCopied, photosGiven: car.photos.length };
  }

  const price = await getPostingPrice("car");
  const { data: created, error } = await admin
    .from("listings")
    .insert({
      ...listingFields,
      type: "car",
      source: "self_listed",
      owner_id: userId,
      feed_id: car.feedId,
      // Draft until the photos are in, so a half-saved car never shows.
      status: "draft",
    })
    .select("id")
    .single();
  if (error || !created) return { outcome: "failed", reason: "saveFailed" };
  const listingId = created.id as string;

  const { error: detailsError } = await admin.from("car_details").insert({ listing_id: listingId, ...detailFields });
  if (detailsError) {
    await admin.from("listings").delete().eq("id", listingId);
    return { outcome: "failed", reason: "saveFailed" };
  }

  const copies = await copyFeedPhotos(admin, listingId, car.photos);
  const status = price !== null ? "draft" : photosToFollow ? "pending_review" : "active";
  await admin.from("listings").update({ photos: copies, feed_photo_urls: car.photos, status }).eq("id", listingId);

  if (price !== null) {
    const { error: cartError } = await admin
      .from("cart_items")
      .insert({ user_id: userId, listing_id: listingId, price_eur: price });
    if (cartError) return { outcome: "failed", reason: "saveFailed" };
  }

  locateLater("listings", listingId);
  return {
    outcome: "created",
    listingId,
    needsPayment: price !== null,
    photosCopied: copies.length,
    photosGiven: car.photos.length,
  };
}

/** After the page has uploaded the dealer's own photos for one car (into
 * that listing's folder, via createListingPhotoUploads): they replace the
 * car's previous computer photos and follow the link copies. A free new
 * car held back for its photos goes live here. Only the car's own poster
 * may call it, and only addresses inside its own folder are accepted. */
export async function attachBulkPhotos(listingId: string, uploadedUrls: string[]): Promise<boolean> {
  const userId = await signedInUserId();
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
export async function fetchFeedLink(link: string): Promise<FeedLinkResult> {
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
    if (isDealerTeamExport(parsed)) return { ok: true, text: JSON.stringify(convertDealerTeam(parsed)) };
  }
  if (result.bytes.byteLength > MAX_FEED_LINK_BYTES) return { ok: false, reason: "tooBig" };
  return { ok: true, text };
}
