// src/app/admin/events/upload/actions.ts
// Checks and saves a file of events (src/lib/event-upload.ts). Saving
// checks everything again: the browser only says which ones were ticked.

"use server";

import { revalidatePath } from "next/cache";
import { eventDay } from "@/lib/event-times";
import { compareEvents, MAX_EVENTS_PER_UPLOAD, readUploadedEvent, type EventRow, type KnownEvent } from "@/lib/event-upload";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export type CheckedEvent =
  | { status: "new" | "same" | "similar"; row: EventRow; like?: string }
  | { status: "problem"; title: string; problem: string };

const SIGNED_OUT = "You may need to sign in again.";

async function adminClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return isAdminRole(profile?.role) ? supabase : null;
}

async function check(supabase: NonNullable<Awaited<ReturnType<typeof adminClient>>>, items: unknown[]): Promise<CheckedEvent[]> {
  const today = eventDay(new Date());
  // Everything not over yet, waiting and hidden ones too. A year back is
  // enough for events that started long ago and still run.
  const { data, error } = await supabase
    .from("events")
    .select("title, title_german, city, starts_at, ends_at, organizer_url")
    .or(`starts_at.gte.${today},ends_at.gte.${today}`)
    .limit(5000);
  if (error) throw new Error(error.message);
  const known: KnownEvent[] = [...data];

  return items.map((item) => {
    const read = readUploadedEvent(item, today);
    if (!read.ok) {
      const title = (item as { title?: unknown } | null)?.title;
      return { status: "problem", title: typeof title === "string" && title ? title.slice(0, 200) : "(no title)", problem: read.problem };
    }
    let similar: KnownEvent | null = null;
    for (const other of known) {
      const result = compareEvents(read.row, other);
      if (result === "same") return { status: "same", row: read.row };
      if (result === "similar") similar ??= other;
    }
    // Also compared with the ones after it, so two files can overlap.
    known.push(read.row);
    return similar ? { status: "similar", row: read.row, like: similar.title } : { status: "new", row: read.row };
  });
}

export async function checkEvents(items: unknown[]): Promise<{ events: CheckedEvent[] } | { error: string }> {
  if (!Array.isArray(items) || items.length === 0) return { error: "There are no events in it." };
  if (items.length > MAX_EVENTS_PER_UPLOAD) return { error: `Please upload at most ${MAX_EVENTS_PER_UPLOAD} events at once.` };
  const supabase = await adminClient();
  if (!supabase) return { error: SIGNED_OUT };
  return { events: await check(supabase, items) };
}

/** Saves the ticked ones: online right away, or waiting for an OK. */
export async function saveEvents(items: unknown[], online: boolean): Promise<{ saved: number } | { error: string }> {
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_EVENTS_PER_UPLOAD) return { error: "Please choose at least one event." };
  const supabase = await adminClient();
  if (!supabase) return { error: SIGNED_OUT };

  const rows = (await check(supabase, items)).flatMap((event) => (event.status === "new" || event.status === "similar" ? [event.row] : []));
  if (rows.length === 0) return { error: "These events are already on the site." };
  const { error } = await supabase
    .from("events")
    .insert(rows.map((row) => ({ ...row, is_active: online === true, pending: online !== true })));
  if (error) return { error: error.message };

  // Their place on the map: the daily job looks them up, one a second is
  // all OpenStreetMap allows. Until then the base they name counts.
  revalidatePath("/admin/events");
  revalidatePath("/events");
  return { saved: rows.length };
}
