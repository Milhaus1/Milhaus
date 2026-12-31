// src/lib/ad-banner-save.ts
// Turns the banner form into the columns to save, uploading its pictures.
// Used by Admin → Ads and by the advertiser's own My ads; both check who's
// asking first, since the upload runs with the service-role client.

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readBannerForm, toBanner, type BannerProblem } from "@/lib/ad-banner";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
/** The browser makes pictures smaller first (banner-form.tsx). */
const MAX_BYTES = 2 * 1024 * 1024;

export async function bannerColumns(
  admin: SupabaseClient,
  id: string,
  current: { banner?: unknown; image_url?: unknown } | null,
  formData: FormData,
): Promise<{ ok: false; problem: BannerProblem } | { ok: true; name: string; row: Record<string, unknown> }> {
  const input = readBannerForm(formData);
  if (!input.ok) return input;

  const files: { key: "logo" | "photo" | "finished"; file: File }[] = [];
  for (const key of input.finished ? (["finished"] as const) : (["logo", "photo"] as const)) {
    const file = formData.get(key);
    if (!(file instanceof File) || file.size === 0) continue;
    if (!TYPES[file.type]) return { ok: false, problem: "pictureFile" };
    if (file.size > MAX_BYTES) return { ok: false, problem: "pictureSize" };
    files.push({ key, file });
  }

  const saved: Partial<Record<"logo" | "photo" | "finished", string>> = {};
  for (const { key, file } of files) {
    // A new name each time, so a swapped picture never comes from a cache.
    const path = `_ads/${id}/${key}-${randomUUID()}.${TYPES[file.type]}`;
    const { error } = await admin.storage.from("listing-photos").upload(path, file, { contentType: file.type });
    if (error) {
      console.error("banner upload failed:", error.message);
      return { ok: false, problem: "upload" };
    }
    saved[key] = admin.storage.from("listing-photos").getPublicUrl(path).data.publicUrl;
  }

  const common = { link_url: input.link, industry: input.industry, updated_at: new Date().toISOString() };
  if (input.finished) {
    const imageUrl = saved.finished ?? (current?.image_url as string | null | undefined) ?? null;
    if (!imageUrl) return { ok: false, problem: "picture" };
    return { ok: true, name: input.name, row: { ...common, image_url: imageUrl, banner: null, heading: null, body_text: null } };
  }
  const before = toBanner(current?.banner);
  const keep = (key: "logo" | "photo") => saved[key] ?? (formData.get(`remove-${key}`) === "on" ? null : (before?.[key] ?? null));
  return {
    ok: true,
    name: input.name,
    row: { ...common, image_url: null, heading: null, body_text: null, banner: { ...input.banner!, logo: keep("logo"), photo: keep("photo") } },
  };
}
