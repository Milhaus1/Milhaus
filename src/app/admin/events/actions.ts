// src/app/admin/events/actions.ts
// Create/edit/approve/hide/delete for the Events page. Charlie enters events
// himself (his ask, 2026-10-14); since 2026-12-29 visitors can also send one
// in (src/app/[locale]/post-event), which waits here to be approved.
// Authorization is enforced by the events RLS policies (admin-only
// writes), not re-checked here — same pattern as the businesses actions.

"use server";

import { locateLater } from "@/lib/geocode";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormResult } from "@/components/keep-form";
import { problemText, readEventInput } from "@/lib/event-input";
import { isEventCategory } from "@/lib/events";
import { createClient } from "@/lib/supabase/server";

function revalidateEventPaths() {
  revalidatePath("/admin/events");
  revalidatePath("/events");
}

async function uploadEventImage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  file: File,
  name: string,
): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const ext = file.name.split(".").pop() || "jpg";
  const path = `_events/${eventId}/${name}.${ext}`;
  // Plain insert, not upsert — every path here is fresh (edits add a
  // timestamp to the name, see updateEvent), and the storage policy
  // permitting this write is insert-only (see
  // 20261014110000_add_events_storage_policy.sql).
  const { error } = await supabase.storage.from("listing-photos").upload(path, file);
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from("listing-photos").getPublicUrl(path);
  return data.publicUrl;
}

/** Admin → Events → Add an event, with optional cover image and photos.
 * Says what's wrong on the form itself and keeps what was typed (until
 * 2026-12-29 a mistake led to an error screen, and a saved event gave no
 * sign that it had been saved). */
export async function createEvent(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const input = readEventInput(formData);
  if (!input.ok) return { error: problemText(input.problem) };

  const supabase = await createClient();
  const eventId = crypto.randomUUID();

  const coverFile = formData.get("coverImage") as File | null;
  const coverImageUrl = coverFile ? await uploadEventImage(supabase, eventId, coverFile, "cover") : null;

  const photoFiles = formData.getAll("photos") as File[];
  const photos: string[] = [];
  for (const [index, file] of photoFiles.entries()) {
    const url = await uploadEventImage(supabase, eventId, file, `photo-${index + 1}`);
    if (url) photos.push(url);
  }

  const { error } = await supabase.from("events").insert({
    id: eventId,
    ...input.row,
    location_details: (formData.get("locationDetails") as string | null)?.trim() || null,
    good_to_know: (formData.get("goodToKnow") as string | null)?.trim() || null,
    cover_image_url: coverImageUrl,
    photos,
  });

  if (error) return { error: error.message };

  // On the map for the Events page's distance filter (2026-11-25).
  locateLater("events", eventId);
  revalidateEventPaths();
  redirect("/admin/events?done=added");
}

/** Admin → Events → Edit (/admin/events/[id]). Added 2026-11-21: events
 * had never had an edit page — Terry found Charlie couldn't change one
 * after adding it. Every field from the Add form, plus: replace or remove
 * the cover photo, remove individual pictures, add more. Removed pictures
 * are only dropped from the event; the files stay in storage (the events
 * storage policy is insert-only, and an orphaned picture costs nothing).
 */
export async function updateEvent(formData: FormData) {
  const id = formData.get("id") as string;
  const back = `/admin/events/${id}`;
  const fail = (message: string): never => redirect(`${back}?error=${encodeURIComponent(message)}`);

  const input = readEventInput(formData);
  if (!input.ok) return fail(problemText(input.problem));

  const supabase = await createClient();
  const { data: current } = await supabase.from("events").select("photos, cover_image_url").eq("id", id).maybeSingle();
  if (!current) fail("That event no longer exists, or you're not signed in as an admin.");

  // New file names on every edit: Supabase's CDN keeps serving the old
  // picture at a reused path.
  const stamp = Date.now();
  let coverImageUrl: string | null = current!.cover_image_url;
  const coverFile = formData.get("coverImage") as File | null;
  if (coverFile && coverFile.size > 0) {
    coverImageUrl = await uploadEventImage(supabase, id, coverFile, `cover-${stamp}`);
  } else if (formData.get("removeCover") === "on") {
    coverImageUrl = null;
  }

  const removed = new Set(formData.getAll("removePhoto") as string[]);
  const photos = ((current!.photos as string[] | null) ?? []).filter((url) => !removed.has(url));
  for (const [index, file] of (formData.getAll("photos") as File[]).entries()) {
    const url = await uploadEventImage(supabase, id, file, `photo-${stamp}-${index + 1}`);
    if (url) photos.push(url);
  }

  const { data: saved, error } = await supabase
    .from("events")
    .update({
      ...input.row,
      location_details: (formData.get("locationDetails") as string | null)?.trim() || null,
      good_to_know: (formData.get("goodToKnow") as string | null)?.trim() || null,
      cover_image_url: coverImageUrl,
      photos,
    })
    .eq("id", id)
    .select("id");
  if (error) fail(error.message);
  if (!saved?.length) fail("That didn't save — you may need to sign in again.");

  // The town may have changed — back on the map (2026-11-25).
  locateLater("events", id);
  revalidateEventPaths();
  revalidatePath(`/events/${id}`);
  redirect(`${back}?saved=1`);
}

/** Admin → Events → the Category picker on each row. The ones added
 * before categories existed (2026-11-09) start with none — this is the
 * quick way to set one without opening Edit. */
export async function setEventCategory(formData: FormData) {
  const id = formData.get("id") as string;
  const category = formData.get("category");
  if (!isEventCategory(category)) throw new Error("Choose a category.");

  const supabase = await createClient();
  // .select("id") so a save that changed nothing (signed out, or not an
  // admin — RLS just skips the row, no error) reports that instead of
  // the picker saying "✓ Saved". Same check as src/app/admin/users/actions.ts.
  const { data, error } = await supabase.from("events").update({ category }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error("That didn't save — you may need to sign in again.");
  }

  revalidateEventPaths();
}

/** Admin → Events → "Hide" / "Unhide" on the public calendar. */
export async function toggleEventActive(formData: FormData) {
  const id = formData.get("id") as string;
  const isActive = formData.get("isActive") === "true";

  const supabase = await createClient();
  const { error } = await supabase.from("events").update({ is_active: !isActive }).eq("id", id);
  if (error) throw new Error(error.message);

  revalidateEventPaths();
}

/** Admin → Events → "Approve": puts an event a visitor sent in online. */
export async function approveEvent(formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .update({ pending: false, is_active: true })
    .eq("id", formData.get("id") as string)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("That didn't save — you may need to sign in again.");
  revalidateEventPaths();
  redirect("/admin/events?done=approved");
}

/** Admin → Events → "Approve all": the waiting events shown on the page. */
export async function approveAllEvents(formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .update({ pending: false, is_active: true })
    .in("id", formData.getAll("id") as string[])
    .eq("pending", true)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("That didn't save — you may need to sign in again.");
  revalidateEventPaths();
  redirect("/admin/events?done=approved");
}

/** Admin → Events → "Delete". */
export async function deleteEvent(formData: FormData) {
  const id = formData.get("id") as string;

  const supabase = await createClient();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidateEventPaths();
}
