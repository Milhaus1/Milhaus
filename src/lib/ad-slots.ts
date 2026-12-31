// src/lib/ad-slots.ts
// Pure types/constants for the ad slots Charlie sells — split out the
// same way src/lib/businesses.ts is, in case a client component ever
// needs these without pulling in @/lib/supabase/server.

import type { AdBanner, AdIndustry } from "@/lib/ad-banner";

export const AD_PLACEMENT_LABELS = {
  site_banner: "Site banner (homepage + every category page)",
  cars_sidebar: "Cars sidebar (/cars only)",
  special_offers: "Special Offers (own page, in turns on the homepage)",
} as const;

export type AdPlacement = keyof typeof AD_PLACEMENT_LABELS;

/** Where advertisers write — replies to the "ad spots ready" email and
 * the "ask for an invoice" button on /advertise. */
export const ADVERTISING_CONTACT_EMAIL = "info@milhaus.de";

/** For order lines, the cart and Stripe invoices, where the long labels
 * above don't fit. */
export const AD_PLACEMENT_SHORT_LABELS: Record<AdPlacement, string> = {
  site_banner: "Site banner",
  cars_sidebar: "Cars sidebar",
  special_offers: "Special Offers banner",
};
export const AD_PLACEMENTS = Object.keys(AD_PLACEMENT_LABELS) as AdPlacement[];

// What to tell an advertiser to design at, per placement — shown on
// /admin/ads and /admin/ads/new so Charlie never has to guess or ask.
export const AD_PLACEMENT_SIZES: Record<AdPlacement, string> = {
  site_banner:
    "Fluid width × fixed height — up to 1536px wide on desktop (96px tall; 80px tall on phones, narrower). Design at roughly 1536×96px, 3072×192px for retina. A smaller/differently-shaped image still works — it just won't fill the full width.",
  cars_sidebar: '300×600px (IAB "Half Page Ad"). Design at 2x for retina: 600×1200px.',
  // Wide 2:1 banners since 2026-12-31; before, 500×600 posters.
  special_offers: "No design needed: put it together from a logo, a photo and one sentence. A finished banner should be 1200×600px (twice as wide as it's tall).",
};

export interface AdSlot {
  id: string;
  placement: AdPlacement;
  advertiserName: string;
  imageUrl: string | null;
  heading: string | null;
  bodyText: string | null;
  /** Special Offers only (2026-12-31): the parts of a banner made with the
   * form, null for a finished picture. */
  banner: AdBanner | null;
  industry: AdIndustry | null;
  linkUrl: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  /** Set on a spot someone bought (an ad order); null on Charlie's own
   * hand-added ads, which never expire. */
  durationDays: number | null;
  /** When a bought spot comes down — null until it first goes live. */
  endsAt: string | null;
  ownerId: string | null;
}
