// src/app/actions/favorites.ts
// Toggle a listing in/out of the current user's favorites. A plain
// server action behind a <form> — no client JS needed, same pattern as
// the admin toggle actions elsewhere in this codebase.

"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** The heart on a card: saves or un-saves a listing for the signed-in user. */
export async function toggleFavorite(formData: FormData) {
  const listingId = formData.get("listingId") as string;
  const wasFavorited = formData.get("wasFavorited") === "true";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Signed out: sign in first, then back to the page the heart was on.
  if (!user) {
    const referer = (await headers()).get("referer");
    const from = referer && URL.canParse(referer) ? new URL(referer) : null;
    const back = from ? from.pathname + from.search : "/";
    redirect(`${back.startsWith("/de") ? "/de" : ""}/sign-in?next=${encodeURIComponent(back)}`);
  }

  if (wasFavorited) {
    await supabase.from("favorites").delete().eq("user_id", user.id).eq("listing_id", listingId);
  } else {
    await supabase.from("favorites").insert({ user_id: user.id, listing_id: listingId });
  }

  // Broad revalidation rather than one exact path — this same card (and
  // its heart state) can show up on the homepage, /listings, /cars, and
  // a listing's own detail page.
  revalidatePath("/", "layout");
}
