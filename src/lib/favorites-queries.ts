// src/lib/favorites-queries.ts
// Server-side reads for a signed-in user's favorited listings — used to
// decide which heart icons render filled, and to sort favorites first
// on /listings and /cars.

import { getActiveListingsByIds } from "@/lib/listings";
import { createClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";

/** Set of listing IDs the given user has favorited. Empty set for a
 * signed-out visitor (callers pass null/undefined user id in that case). */
export async function getFavoriteListingIds(userId: string | null | undefined): Promise<Set<string>> {
  if (!userId) return new Set();

  const supabase = await createClient();
  const { data, error } = await supabase.from("favorites").select("listing_id").eq("user_id", userId);

  if (error) {
    console.error("getFavoriteListingIds failed:", error.message);
    return new Set();
  }
  return new Set((data ?? []).map((row) => row.listing_id as string));
}

/** The saved ads that are still online, newest save first, and how many
 * saved ones aren't any more. */
export async function getFavoriteListings(userId: string): Promise<{ listings: Listing[]; gone: number }> {
  const supabase = await createClient();
  const { data: saved, error } = await supabase
    .from("favorites")
    .select("listing_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error || !saved) {
    if (error) console.error("getFavoriteListings failed:", error.message);
    return { listings: [], gone: 0 };
  }
  const ids = saved.map((row) => row.listing_id as string);
  const listings = await getActiveListingsByIds(ids);
  const byId = new Map(listings.map((listing) => [listing.id, listing]));
  return {
    listings: ids.flatMap((id) => byId.get(id) ?? []),
    gone: ids.length - byId.size,
  };
}
