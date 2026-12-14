// src/app/admin/events/actions.ts
// Create/edit/toggle/delete for the Events calendar — Charlie hand-enters
// every event himself (his ask, via Terry: no self-serve submission, no
// review queue, modeled on the businesses directory but without its
// consent-verification system — this is public event info Charlie is
// choosing to publish, not a third party's private contact details).
// Authorization is enforced by the events RLS policies (admin-only
// writes), not re-checked here — same pattern as the businesses actions.

"use server";

import { locateLater } from "@/lib/geocode";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eventMoment } from "@/lib/event-times";
import { isEventCategory } from "@/lib/events";
import { createClient } from "@/lib/supabase/server";

/** The organizer as shown on the site. Terry's ask, 2026-11-21: Charlie
 * often knows an event's website but not who runs it, so the name may be
 * left empty and the website's address stands in for it —
 * "https://www.punschwald.de/stuttgart/" shows as "punschwald.de". It's
 * saved into organizer_name (a required column), so the event cards, the
 * Organizer filter and search all pick it up with no further changes.
 * Returns null when there's neither a name nor a usable website. */
function organizerLabel(name: string | null | undefined, url: string | null | undefined): string | null {
  if (name) return name;
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

const ORGANIZER_MISSING = "Enter the organizer's name or their website (or both).";

/** The event's start and end from the form's separate date and time boxes
 * (2026-11-25 — see src/lib/event-times.ts for why they're separate and
 * why times are read as German time). An end time with no end date means
 * the same day ("4 PM to 9 PM"); an end date needs a closing time.
 * Returns an error message for Charlie instead when something's missing. */
function readEventTimes(formData: FormData): { startsAt: Date; endsAt: Date | null } | string {
  const text = (name: string) => (formData.get(name) as string | null)?.trim() || null;
  const startDate = text("startDate");
  const startTime = text("startTime");
  const endDate = text("endDate");
  const endTime = text("endTime");
  if (!startDate) return "Enter the date the event starts.";
  if (!startTime) return "Enter the time the event starts.";
  const startsAt = eventMoment(startDate, startTime);
  if (!startsAt) return "The start date or time isn't a real date or time.";
  if (endDate && !endTime) return "Enter the time the event ends on its last day.";
  let endsAt: Date | null = null;
  if (endTime) {
    endsAt = eventMoment(endDate ?? startDate, endTime);
    if (!endsAt) return "The end date or time isn't a real date or time.";
    if (endsAt <= startsAt) return "The end has to be after the start.";
  }
  return { startsAt, endsAt };
}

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

/** Admin → Events → Add an event, with optional cover image and photos. */
export async function createEvent(formData: FormData) {
  const title = (formData.get("title") as string | null)?.trim();
  const organizerUrl = (formData.get("organizerUrl") as string | null)?.trim() || null;
  const organizerName = organizerLabel((formData.get("organizerName") as string | null)?.trim(), organizerUrl);
  const city = (formData.get("city") as string | null)?.trim();
  const times = readEventTimes(formData);
  if (!title) throw new Error("Title is required.");
  if (!organizerName) throw new Error(ORGANIZER_MISSING);
  if (!city) throw new Error("City is required.");
  if (typeof times === "string") throw new Error(times);
  // Required for new events (Charlie's categories ask, 2026-11-09), so
  // every new event shows up under one of the /events "Type" filters.
  const category = formData.get("category");
  if (!isEventCategory(category)) throw new Error("Choose a category.");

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
    title,
    description: (formData.get("description") as string | null) || null,
    location_details: (formData.get("locationDetails") as string | null)?.trim() || null,
    good_to_know: (formData.get("goodToKnow") as string | null)?.trim() || null,
    organizer_name: organizerName,
    organizer_url: organizerUrl,
    city,
    base: (formData.get("base") as string | null) || null,
    category,
    starts_at: times.startsAt.toISOString(),
    ends_at: times.endsAt ? times.endsAt.toISOString() : null,
    cover_image_url: coverImageUrl,
    photos,
  });

  if (error) throw new Error(error.message);

  // On the map for the Events page's distance filter (2026-11-25).
  locateLater("events", eventId);
  revalidateEventPaths();
}

/** Admin → Events → Edit (/admin/events/[id]). Added 2026-11-21: events
 * had never had an edit page — Terry found Charlie couldn't change one
 * after adding it. Every field from the Add form, plus: replace or remove
 * the cover photo, remove individual pictures, add more. Removed pictures
 * are only dropped from the event; the files stay in storage (the events
 * storage policy is insert-only, and an orphaned picture costs nothing).
 *
 * Times: read as German time by readEventTimes, the same as createEvent
 * (until 2026-11-25 they were stored "as typed" in UTC — see
 * src/lib/event-times.ts for why that changed). */
export async function updateEvent(formData: FormData) {
  const id = formData.get("id") as string;
  const back = `/admin/events/${id}`;
  const fail = (message: string): never => redirect(`${back}?error=${encodeURIComponent(message)}`);

  const title = (formData.get("title") as string | null)?.trim();
  const organizerUrl = (formData.get("organizerUrl") as string | null)?.trim() || null;
  const organizerName = organizerLabel((formData.get("organizerName") as string | null)?.trim(), organizerUrl);
  const city = (formData.get("city") as string | null)?.trim();
  const times = readEventTimes(formData);
  const category = formData.get("category");
  if (!title) fail("Title is required.");
  if (!organizerName) fail(ORGANIZER_MISSING);
  if (!city) fail("City is required.");
  if (typeof times === "string") fail(times as string);
  if (!isEventCategory(category)) fail("Choose a category.");
  const { startsAt, endsAt } = times as { startsAt: Date; endsAt: Date | null };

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
      title,
      description: (formData.get("description") as string | null)?.trim() || null,
      location_details: (formData.get("locationDetails") as string | null)?.trim() || null,
      good_to_know: (formData.get("goodToKnow") as string | null)?.trim() || null,
      organizer_name: organizerName,
      organizer_url: organizerUrl,
      city,
      base: (formData.get("base") as string | null) || null,
      category,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt ? endsAt.toISOString() : null,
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

/** Admin → Events → "Delete". */
export async function deleteEvent(formData: FormData) {
  const id = formData.get("id") as string;

  const supabase = await createClient();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidateEventPaths();
}
