// src/lib/safe-fetch.ts
// Downloads a web address that a user typed, without letting the server
// be pointed at private addresses (a classic trick to make a server read
// its own internal network): https only, no user:password in the link,
// every hostname — including each redirect, 3 at most — must resolve to
// a public address, a size cap, and a timeout (15 seconds unless the caller asks for more).
//
// First written inside src/lib/feed-photos.ts for copying dealers' car
// photos (2026-12-07); moved here on 2026-12-19 so the bulk upload's
// "paste a link" box (Charlie: Michelle sends her cars as a link) uses
// the very same checks. Server only.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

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

/** Download one address, following at most 3 redirects, each one
 * checked. `timeoutMs` covers each hop's whole download: 15 s suits a
 * photo; a dealer's 50 MB stock export (2026-12-22) is given longer. */
export async function safeFetch(
  link: string,
  maxBytes: number,
  timeoutMs = 15000,
): Promise<{ bytes: ArrayBuffer; type: string } | { failed: "badLink" | "notReached" | "tooBig" }> {
  let current = link;
  for (let hop = 0; hop < 4; hop++) {
    if (!(await isPublicHttps(current))) return { failed: hop === 0 ? "badLink" : "notReached" };
    const response = await fetch(current, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": "Milhaus/1.0 (+https://www.milhaus.de)" },
      cache: "no-store",
    }).catch(() => null);
    if (!response) return { failed: "notReached" };
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      if (!next) return { failed: "notReached" };
      current = new URL(next, current).toString();
      continue;
    }
    if (!response.ok) return { failed: "notReached" };
    if (Number(response.headers.get("content-length") ?? 0) > maxBytes) return { failed: "tooBig" };
    const bytes = await response.arrayBuffer().catch(() => null);
    if (!bytes || bytes.byteLength === 0) return { failed: "notReached" };
    if (bytes.byteLength > maxBytes) return { failed: "tooBig" };
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    return { bytes, type };
  }
  return { failed: "notReached" };
}
