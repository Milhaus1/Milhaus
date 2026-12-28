// src/lib/save-feed-car.ts
// Saves one checked car from a dealer's car file as an ad: a new stock
// number becomes a new ad, a known one updates its ad for free. Moved out
// of src/app/[locale]/post-car/bulk/actions.ts on 2026-12-27 so the daily
// automatic import (src/lib/car-feed-import.ts) follows exactly the same
// rules as the bulk upload page; that file's header explains them (price,
// cart, photos).
//
// Server only, and it checks no permissions: the caller must already have
// established that cars may be saved for `userId`.

import type { SupabaseClient } from "@supabase/supabase-js";
import { type FeedCar, MAX_FEED_PHOTOS } from "@/lib/car-feed";
import { copyFeedPhotos, isFeedCopy, removeStoredPhotos } from "@/lib/feed-photos";
import { locateLater } from "@/lib/geocode";
import { getPostingPrice } from "@/lib/listing-prices";

export type SavedFeedCar =
  | {
      outcome: "created" | "updated";
      listingId: string;
      needsPayment: boolean;
      photosCopied: number;
      photosGiven: number;
    }
  | { outcome: "failed"; reason: "saveFailed" };

/** `photosToFollow`: see saveBulkCar. `locate: false` leaves the map
 * lookup to the caller: OpenStreetMap allows one lookup a second, and the
 * automatic import saves a hundred cars in one go. `free` skips the
 * posting price: dealers in Admin → Dealers are billed directly. */
export async function saveFeedCar(
  admin: SupabaseClient,
  userId: string,
  car: FeedCar,
  { photosToFollow = false, locate = true, free = false }: { photosToFollow?: boolean; locate?: boolean; free?: boolean } = {},
): Promise<SavedFeedCar> {
  const postingPrice = async () => (free ? null : getPostingPrice("car"));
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
      const price = await postingPrice();
      if (price === null) {
        await admin.from("listings").update({ status: "active" }).eq("id", existing.id);
      } else {
        needsPayment = true;
        const { data: inCart } = await admin.from("cart_items").select("id").eq("listing_id", existing.id).maybeSingle();
        if (!inCart) await admin.from("cart_items").insert({ user_id: userId, listing_id: existing.id, price_eur: price });
      }
    }
    if (locate) locateLater("listings", existing.id);
    return { outcome: "updated", listingId: existing.id, needsPayment, photosCopied, photosGiven: car.photos.length };
  }

  const price = await postingPrice();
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

  if (locate) locateLater("listings", listingId);
  return {
    outcome: "created",
    listingId,
    needsPayment: price !== null,
    photosCopied: copies.length,
    photosGiven: car.photos.length,
  };
}
