// src/app/[locale]/post-car/bulk/actions.ts
// Saves one car from a dealer's uploaded file (bulk upload, Terry
// 2026-12-07). The page calls this once per car, so it can show progress
// ("Saving 4 of 12…") and no single request has to copy hundreds of
// photos.
//
// - A stock number this account hasn't uploaded before → a new ad. With
//   a posting price it's saved as a draft and put in the cart (one line
//   per car — "each ad is a separate charge"); /cart's Stripe checkout
//   then publishes them all, as for a single car. Free → live at once.
// - A stock number already uploaded → that ad is updated, at no charge
//   (a dealer fixing a price shouldn't pay again). Its status and 30 days
//   are left alone; an expired one is renewed from My Listings as usual.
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

import { checkFeedCar } from "@/lib/car-feed";
import { copyFeedPhotos, removeStoredPhotos } from "@/lib/feed-photos";
import { locateLater } from "@/lib/geocode";
import { getPostingPrice } from "@/lib/listing-prices";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type BulkCarResult =
  | { outcome: "created" | "updated"; needsPayment: boolean; photosCopied: number; photosGiven: number }
  | { outcome: "failed"; reason: "signedOut" | "notConfirmed" | "invalid" | "saveFailed" };

export async function saveBulkCar(rawCar: unknown, rightsConfirmed: boolean): Promise<BulkCarResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { outcome: "failed", reason: "signedOut" };
  if (!rightsConfirmed) return { outcome: "failed", reason: "notConfirmed" };

  const { car } = checkFeedCar(rawCar, 1);
  if (!car) return { outcome: "failed", reason: "invalid" };

  const admin = createAdminClient();
  const listingFields = {
    title: car.title,
    description: car.description,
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
    .eq("owner_id", user.id)
    .eq("feed_id", car.feedId)
    .eq("type", "car")
    .maybeSingle();

  if (existing) {
    const { error } = await admin.from("listings").update(listingFields).eq("id", existing.id);
    const { error: detailsError } = await admin.from("car_details").update(detailFields).eq("listing_id", existing.id);
    if (error || detailsError) return { outcome: "failed", reason: "saveFailed" };

    // Photos only when the file's list changed — copying 20 photos for
    // every car on every re-upload would be slow for nothing.
    let photosCopied = (existing.photos as string[]).length;
    const previous = (existing.feed_photo_urls as string[]) ?? [];
    if (previous.join("\n") !== car.photos.join("\n")) {
      const stored = await copyFeedPhotos(admin, existing.id, car.photos);
      await admin.from("listings").update({ photos: stored, feed_photo_urls: car.photos }).eq("id", existing.id);
      await removeStoredPhotos(admin, existing.id, existing.photos as string[]);
      photosCopied = stored.length;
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
        if (!inCart) await admin.from("cart_items").insert({ user_id: user.id, listing_id: existing.id, price_eur: price });
      }
    }
    locateLater("listings", existing.id);
    return { outcome: "updated", needsPayment, photosCopied, photosGiven: car.photos.length };
  }

  const price = await getPostingPrice("car");
  const { data: created, error } = await admin
    .from("listings")
    .insert({
      ...listingFields,
      type: "car",
      source: "self_listed",
      owner_id: user.id,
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

  const stored = await copyFeedPhotos(admin, listingId, car.photos);
  await admin
    .from("listings")
    .update({ photos: stored, feed_photo_urls: car.photos, ...(price === null ? { status: "active" } : {}) })
    .eq("id", listingId);

  if (price !== null) {
    const { error: cartError } = await admin
      .from("cart_items")
      .insert({ user_id: user.id, listing_id: listingId, price_eur: price });
    if (cartError) return { outcome: "failed", reason: "saveFailed" };
  }

  locateLater("listings", listingId);
  return { outcome: "created", needsPayment: price !== null, photosCopied: stored.length, photosGiven: car.photos.length };
}
