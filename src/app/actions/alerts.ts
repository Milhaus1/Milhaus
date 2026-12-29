// src/app/actions/alerts.ts
// Everything on My Milhaus and the "Email me new matches" button
// (2026-12-29). Each one works for the signed-in person only: whose data
// it is always comes from the session, never from what the browser sends.
// Reading and deleting go through the person's own database rights;
// saving needs the server's (see 20261229160000_add_email_alerts.sql).

"use server";

import { getLocale } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid, switchAllOff } from "@/lib/alerts";
import { getActiveListings } from "@/lib/listings";
import { cleanFilters, isSearchKind, listingTypeOf, matchesSearch, type SearchFilters } from "@/lib/saved-search";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const MAX_ALERTS = 10;

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

async function requireUser() {
  const { supabase, user } = await signedIn();
  if (!user) redirect(`${(await getLocale()) === "de" ? "/de" : ""}/sign-in?next=/favorites`);
  return { supabase, user };
}

export type SaveAlertResult = { ok: true; email: string } | { ok: false; reason: "signIn" | "tooMany" | "failed" };

/** "Email me new matches": remembers the search and what already matches,
 * so the first email is about ads that aren't here yet. */
export async function saveAlert(kind: string, input: SearchFilters): Promise<SaveAlertResult> {
  const { supabase, user } = await signedIn();
  if (!user?.email) return { ok: false, reason: "signIn" };
  if (!isSearchKind(kind)) return { ok: false, reason: "failed" };
  const filters = cleanFilters(kind, input);

  const { data: existing, error: readError } = await supabase.from("saved_searches").select("id, kind, filters").eq("user_id", user.id);
  if (readError) return { ok: false, reason: "failed" };
  const same = existing.find((row) => row.kind === kind && JSON.stringify(cleanFilters(kind, row.filters)) === JSON.stringify(filters));
  if (!same && existing.length >= MAX_ALERTS) return { ok: false, reason: "tooMany" };

  const seen_ids = (await getActiveListings(listingTypeOf(kind)))
    .filter((listing) => matchesSearch(listing, kind, filters))
    .map((listing) => listing.id);
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { error: settingsError } = await admin
    .from("email_settings")
    .upsert({ user_id: user.id, language: await getLocale() }, { onConflict: "user_id" });
  const { error } = same
    ? await admin.from("saved_searches").update({ emails: true, emails_at: now, seen_ids }).eq("id", same.id).eq("user_id", user.id)
    : await admin.from("saved_searches").insert({ user_id: user.id, kind, filters, seen_ids, emails_at: now });
  if (settingsError || error) {
    console.error("saveAlert failed:", settingsError?.message ?? error?.message);
    return { ok: false, reason: "failed" };
  }
  revalidatePath("/", "layout");
  return { ok: true, email: user.email };
}

/** Emails for one saved search on or off. Switched on again, it starts
 * from what matches now, not from when it was switched off. */
export async function setAlertEmails(formData: FormData) {
  const { supabase, user } = await requireUser();
  const id = formData.get("id");
  if (!isUuid(id)) return;
  if (formData.get("on") !== "true") {
    const { error } = await createAdminClient().from("saved_searches").update({ emails: false }).eq("id", id).eq("user_id", user.id);
    if (error) throw new Error(error.message);
  } else {
    const { data: row } = await supabase.from("saved_searches").select("kind, filters").eq("id", id).eq("user_id", user.id).maybeSingle();
    if (row && !(await saveAlert(row.kind, row.filters as SearchFilters)).ok) throw new Error("Couldn't switch the alert on.");
  }
  revalidatePath("/", "layout");
}

export async function deleteAlert(formData: FormData) {
  const { supabase, user } = await requireUser();
  const id = formData.get("id");
  if (!isUuid(id)) return;
  const { error } = await supabase.from("saved_searches").delete().eq("id", id).eq("user_id", user.id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/** "Email me when a saved ad gets cheaper or is gone." Off until someone
 * switches it on. */
export async function setFavoriteUpdates(formData: FormData) {
  const { user } = await requireUser();
  const on = formData.get("on") === "true";
  const { error } = await createAdminClient()
    .from("email_settings")
    .upsert(
      {
        user_id: user.id,
        favorite_updates: on,
        ...(on ? { favorite_updates_at: new Date().toISOString(), language: await getLocale() } : {}),
      },
      { onConflict: "user_id" },
    );
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function stopAllEmails() {
  const { user } = await requireUser();
  await switchAllOff(createAdminClient(), user.id);
  revalidatePath("/", "layout");
}

/** Takes saved ads that are no longer online off the list. */
export async function removeGoneFavorites() {
  const { supabase, user } = await requireUser();
  // Service role: people can't see ads that are offline, so their own
  // rights can't tell which those are.
  const { data, error: readError } = await createAdminClient()
    .from("favorites")
    .select("listing_id, listings!inner(status)")
    .eq("user_id", user.id)
    .neq("listings.status", "active");
  if (readError) throw new Error(readError.message);
  const { error } = await supabase
    .from("favorites")
    .delete()
    .eq("user_id", user.id)
    .in("listing_id", (data ?? []).map((row) => row.listing_id as string));
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/** Every saved ad, saved search and email setting, for good. The account
 * itself and their own ads stay (deleting those is on My listings). */
export async function deleteAllSaved() {
  const { user } = await requireUser();
  const admin = createAdminClient();
  for (const table of ["saved_searches", "favorites", "email_settings"]) {
    const { error } = await admin.from(table).delete().eq("user_id", user.id);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/", "layout");
  redirect(`${(await getLocale()) === "de" ? "/de" : ""}/favorites?deleted=1`);
}
