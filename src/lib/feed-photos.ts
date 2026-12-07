// src/lib/feed-photos.ts
// Copies the photos named in a dealer's car file (bulk upload, Terry
// 2026-12-07) into Milhaus' own listing-photos storage, so an ad keeps
// working when the dealer's website moves or deletes its pictures, and
// every photo is served the same way as a hand-uploaded one.
//
// The server fetches links a user typed, so it guards against being
// pointed at private addresses (a classic trick to make a server read
// its own internal network): https only, every hostname — including each
// redirect — must resolve to a public address, images only, 10 MB each.
// A photo that fails any check is skipped; the car is still saved.
//
// Server only — it uses the service-role client.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";

const BUCKET = "listing-photos";
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 6) {
    const a = address.toLowerCase();
    if (a.startsWith("::ffff:")) return isPrivateAddress(a.slice(7));
    return a === "::1" || a === "::" || a.startsWith("fc") || a.startsWith("fd") || a.startsWith("fe8") || a.startsWith("fe9") || a.startsWith("fea") || a.startsWith("feb");
  }
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

async function isPublicHttps(link: string): Promise<boolean> {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  try {
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

/** Download one photo, following at most 3 redirects, each one checked. */
async function download(link: string): Promise<{ bytes: ArrayBuffer; ext: string; type: string } | null> {
  let current = link;
  for (let hop = 0; hop < 4; hop++) {
    if (!(await isPublicHttps(current))) return null;
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
      headers: { "User-Agent": "Milhaus/1.0 (+https://www.milhaus.de)" },
      cache: "no-store",
    }).catch(() => null);
    if (!response) return null;
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      if (!next) return null;
      current = new URL(next, current).toString();
      continue;
    }
    if (!response.ok) return null;
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const ext = TYPES[type];
    if (!ext) return null;
    if (Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const bytes = await response.arrayBuffer().catch(() => null);
    if (!bytes || bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return null;
    return { bytes, ext, type };
  }
  return null;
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
