// src/lib/dealers.ts
// Dealers set up and run by an admin (Admin → Dealers, 2026-12-28; see the
// 20261228130000_add_dealers migration): reading them, and importing one
// dealer's car file. Used by the admin pages and by the nightly job
// (/api/cron/import-cars).

import type { SupabaseClient } from "@supabase/supabase-js";
import { importCarFeed, type ImportResult } from "@/lib/car-feed-import";
import type { FeedReaderOptions } from "@/lib/dealerteam-feed";
import { createClient } from "@/lib/supabase/server";

export type Dealer = {
  id: string;
  name: string;
  photoUrl: string | null;
  bannerUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  websiteUrl: string | null;
  bio: string | null;
  feedUrl: string | null;
  /** How their file is read (2026-12-30), e.g. DealerTeam "In Recon" cars too. */
  feedOptions: FeedReaderOptions;
  importOn: boolean;
  canSignIn: boolean;
  permissionNote: string;
  /** Where their OK for Instagram and Facebook is saved; null: not agreed. */
  socialNote: string | null;
  permissionAt: string;
  importRunning: boolean;
  importTriedAt: string | null;
  importOkAt: string | null;
  importResult: ImportResult | null;
};

const SELECT =
  "id, feed_url, feed_options, import_on, can_sign_in, permission_note, social_note, permission_at, import_running_until, import_tried_at, import_ok_at, import_result, profile:profiles!dealers_id_fkey(display_name, photo_url, cover_image_url, contact_email, contact_phone, contact_whatsapp, website_url, bio)";

function mapDealer(row: Record<string, unknown>): Dealer {
  const profile = (row.profile ?? {}) as Record<string, string | null>;
  const until = row.import_running_until as string | null;
  return {
    id: row.id as string,
    name: profile.display_name || profile.contact_email || "No name",
    photoUrl: profile.photo_url ?? null,
    bannerUrl: profile.cover_image_url ?? null,
    contactEmail: profile.contact_email ?? null,
    contactPhone: profile.contact_phone ?? null,
    contactWhatsapp: profile.contact_whatsapp ?? null,
    websiteUrl: profile.website_url ?? null,
    bio: profile.bio ?? null,
    feedUrl: row.feed_url as string | null,
    feedOptions: (row.feed_options as FeedReaderOptions | null) ?? {},
    importOn: Boolean(row.import_on),
    canSignIn: Boolean(row.can_sign_in),
    permissionNote: row.permission_note as string,
    socialNote: (row.social_note as string | null | undefined) ?? null,
    permissionAt: row.permission_at as string,
    importRunning: until !== null && new Date(until).getTime() > Date.now(),
    importTriedAt: row.import_tried_at as string | null,
    importOkAt: row.import_ok_at as string | null,
    importResult: row.import_result as ImportResult | null,
  };
}

/** Admins only: Row Level Security gives anyone else nothing. */
export async function getDealers(): Promise<Dealer[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("dealers").select(SELECT);
  if (error) {
    console.error("getDealers failed:", error.message);
    return [];
  }
  return ((data ?? []) as Record<string, unknown>[]).map(mapDealer).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getDealer(id: string): Promise<Dealer | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("dealers").select(SELECT).eq("id", id).maybeSingle();
  if (error) console.error("getDealer failed:", error.message);
  return data ? mapDealer(data as Record<string, unknown>) : null;
}

/** How long an import may hold its lock: a little over the 300 s after
 * which Vercel stops it. If it dies, the next one can start after this. */
const LOCK_SECONDS = 360;

/** Marks a dealer's import as running and returns their file's address, or
 * null if there's no file or an import is already running. */
export async function claimImport(admin: SupabaseClient, dealerId: string): Promise<string | null> {
  const { data, error } = await admin.rpc("claim_dealer_import", { p_dealer: dealerId, p_seconds: LOCK_SECONDS });
  if (error) throw new Error(`Starting the import failed: ${error.message}`);
  return (data as string | null) ?? null;
}

/** Imports a claimed dealer's file, read with their reader settings, and
 * records how it went. */
export async function runImport(admin: SupabaseClient, dealerId: string, feedUrl: string, stopAt: number): Promise<ImportResult> {
  let result: ImportResult;
  try {
    const { data: settings } = await admin.from("dealers").select("feed_options").eq("id", dealerId).maybeSingle();
    const options = (settings?.feed_options as FeedReaderOptions | null) ?? {};
    result = await importCarFeed(admin, feedUrl, dealerId, stopAt, options);
  } catch (problem) {
    console.error(`import of dealer ${dealerId}:`, problem);
    result = { ok: false, error: "Something went wrong while saving the cars." };
  }
  const { error } = await admin
    .from("dealers")
    .update({
      import_running_until: null,
      import_result: result,
      // Only a complete run counts as done; otherwise the night's next run carries on.
      ...(result.ok && result.notReached === 0 ? { import_ok_at: new Date().toISOString() } : {}),
    })
    .eq("id", dealerId);
  if (error) console.error(`recording the import of dealer ${dealerId} failed:`, error.message);
  return result;
}

const HOUR_MS = 60 * 60 * 1000;

/** The dealers whose nightly import is still to do, longest-waiting first.
 * Done once per night (20 h, so a slightly earlier run still counts as the
 * next day); a file that failed is tried again after an hour. */
export async function dueDealers(admin: SupabaseClient): Promise<string[]> {
  const { data, error } = await admin
    .from("dealers")
    .select("id, import_ok_at, import_tried_at, import_result")
    .eq("import_on", true);
  if (error) throw new Error(`Reading the dealers failed: ${error.message}`);
  const now = Date.now();
  const since = (value: unknown) => (value ? now - new Date(value as string).getTime() : Infinity);
  return (data ?? [])
    .filter((dealer) => {
      if (since(dealer.import_ok_at) < 20 * HOUR_MS) return false;
      const last = dealer.import_result as ImportResult | null;
      const unfinished = last?.ok === true && last.notReached > 0;
      return unfinished || since(dealer.import_tried_at) > 0.9 * HOUR_MS;
    })
    .sort((a, b) => since(b.import_tried_at) - since(a.import_tried_at))
    .map((dealer) => dealer.id as string);
}
