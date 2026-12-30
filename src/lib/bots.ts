// src/lib/bots.ts
// Search engines, link previews and other programs, by the name they give
// themselves. They're left out of every view count (2026-12-30: until then
// only the traffic counter did, and the total on each ad was far too high).

const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|monitor|curl|python|node|axios|wget/i;

/** Sending no name at all counts as a program too. */
export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOTS.test(userAgent);
}
