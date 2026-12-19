// src/lib/feed-photos.ts
// Copies the photos named in a dealer's car file (bulk upload, Terry
// 2026-12-07) into Milhaus' own listing-photos storage, so an ad keeps
// working when the dealer's website moves or deletes its pictures, and
// every photo is served the same way as a hand-uploaded one.
//
// The server fetches links a user typed, so every download goes through
// src/lib/safe-fetch.ts (https only, public addresses only, each redirect
// checked), plus: images only, 10 MB each. A photo that fails any check
// is skipped; the car is still saved.
//
// Server only — it uses the service-role client.

import type { SupabaseClient } from "@supabase/supabase-js";
import { safeFetch } from "@/lib/safe-fetch";

const BUCKET = "listing-photos";
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Download one photo (checked by safeFetch): JPEG, PNG or WebP only. */
async function download(link: string): Promise<{ bytes: ArrayBuffer; ext: string; type: string } | null> {
  const result = await safeFetch(link, MAX_BYTES);
  if ("failed" in result) return null;
  const ext = TYPES[result.type];
  return ext ? { bytes: result.bytes, ext, type: result.type } : null;
}

/** Copy each link into `${listingId}/…`, in order, a few at a time.
 * Returns the stored photos' public addresses (failed ones left out). */
export async function copyFeedPhotos(admin: SupabaseClient, listingId: string, links: string[]): Promise<string[]> {
  const stamp = Date.now();
  const stored: (string | null)[] = new Array(links.length).fill(null);
  for (let start = 0; start < links.length; start += 4) {
    await Promise.all(
      links.slice(start, start + 4).map(async (link, offset) => {
        const index = start + offset;
        const photo = await download(link);
        if (!photo) return;
        // "feed-…", not "photo-…": tells a photo copied from the file's
        // links apart from one the dealer added from their computer, so
        // a re-upload replaces only the copies (see bulk/actions.ts).
        const path = `${listingId}/feed-${stamp}-${index + 1}.${photo.ext}`;
        const { error } = await admin.storage.from(BUCKET).upload(path, photo.bytes, { contentType: photo.type });
        if (error) return;
        stored[index] = admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }),
    );
  }
  return stored.filter((url): url is string => url !== null);
}

/** Was this stored photo copied from a file's link (vs. added from the
 * dealer's computer)? */
export function isFeedCopy(photoUrl: string): boolean {
  return /\/feed-\d+-\d+\.[a-z]+$/.test(photoUrl);
}

/** Delete a listing's old stored photos after they've been replaced.
 * Only touches files inside that listing's own folder. */
export async function removeStoredPhotos(admin: SupabaseClient, listingId: string, photoUrls: string[]): Promise<void> {
  const marker = `/object/public/${BUCKET}/`;
  const paths = photoUrls
    .map((url) => decodeURIComponent(url.split(marker)[1] ?? ""))
    .filter((path) => path.startsWith(`${listingId}/`));
  if (paths.length > 0) await admin.storage.from(BUCKET).remove(paths);
}
