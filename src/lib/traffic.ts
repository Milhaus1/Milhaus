// src/lib/traffic.ts
// The traffic counter (Charlie's side, 2026-12-28): views and contact
// clicks per ad, for everyone who posts. This file has the shared names
// and the reads; counting is TrafficTracker → /api/track →
// record_traffic() (see the 20261228120000_add_traffic_counter migration).

import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const TRAFFIC_EVENTS = ["view", "whatsapp", "email", "phone", "website"] as const;
export type TrafficEvent = (typeof TRAFFIC_EVENTS)[number];
export type TrafficKind = "listing" | "business";

/** Events are counted in a table of their own (src/lib/event-traffic.ts):
 * "event" is one event's page, "events" the page that lists them. */
export type CountedKind = TrafficKind | "event" | "events";
export const EVENT_TRAFFIC_EVENTS = ["view", "website", "calendar", "directions"] as const;
export type CountedEvent = TrafficEvent | (typeof EVENT_TRAFFIC_EVENTS)[number];

export const TRAFFIC_PERIODS = [7, 30] as const;
export type TrafficPeriod = (typeof TRAFFIC_PERIODS)[number];

/** From a ?traffic= URL value; anything else is the 30-day view. */
export function trafficPeriod(value: string | undefined): TrafficPeriod {
  return value === "7" ? 7 : 30;
}

export type TrafficCounts = { views: number; whatsapp: number; email: number; phone: number; website: number };

export const NO_TRAFFIC: TrafficCounts = { views: 0, whatsapp: 0, email: 0, phone: 0, website: 0 };

export function contactClicks(counts: TrafficCounts): number {
  return counts.whatsapp + counts.email + counts.phone + counts.website;
}

export type SellerTraffic = {
  days: TrafficPeriod;
  /** The first counted day, while that's less than `days` ago. */
  startedOn: string | null;
  totals: TrafficCounts;
  /** The same number of days before, or null while counting hasn't been
   * running long enough to compare. */
  previous: { views: number; contacts: number } | null;
  /** By listing or business id. */
  byAd: Map<string, TrafficCounts>;
};

function toCounts(row: Record<string, unknown>): TrafficCounts {
  return {
    views: Number(row.views) || 0,
    whatsapp: Number(row.whatsapp) || 0,
    email: Number(row.email) || 0,
    phone: Number(row.phone) || 0,
    website: Number(row.website) || 0,
  };
}

function add(a: TrafficCounts, b: TrafficCounts): TrafficCounts {
  return {
    views: a.views + b.views,
    whatsapp: a.whatsapp + b.whatsapp,
    email: a.email + b.email,
    phone: a.phone + b.phone,
    website: a.website + b.website,
  };
}

/** Null if it can't be read, e.g. before the migration has run: the page
 * then simply leaves the section out. */
export async function getSellerTraffic(ownerId: string, days: TrafficPeriod, client?: SupabaseClient): Promise<SellerTraffic | null> {
  // `client`: the service-role one, for a dealer's report link only.
  const supabase = client ?? (await createClient());
  const [{ data, error }, { data: first }] = await Promise.all([
    supabase.rpc("traffic_per_ad", { p_owner: ownerId, p_days: days }),
    supabase.from("traffic_daily").select("day").order("day").limit(1),
  ]);
  if (error) {
    console.error("getSellerTraffic failed:", error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  const byAd = new Map(rows.map((row) => [row.ad_id as string, toCounts(row)]));
  const countingSince = first?.[0]?.day ? new Date(first[0].day as string).getTime() : null;
  const comparable = countingSince !== null && Date.now() - countingSince >= 2 * days * 24 * 60 * 60 * 1000;
  return {
    days,
    startedOn: countingSince !== null && Date.now() - countingSince < days * 24 * 60 * 60 * 1000 ? (first![0].day as string) : null,
    totals: [...byAd.values()].reduce(add, NO_TRAFFIC),
    previous: comparable
      ? {
          views: rows.reduce((sum, row) => sum + (Number(row.prev_views) || 0), 0),
          contacts: rows.reduce((sum, row) => sum + (Number(row.prev_contacts) || 0), 0),
        }
      : null,
    byAd,
  };
}

export type SellerTrafficRow = TrafficCounts & { ownerId: string; ads: number };

/** Admin → Traffic: one row per seller, most contact clicks first. */
export async function getTrafficBySeller(days: TrafficPeriod): Promise<SellerTrafficRow[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("traffic_per_seller", { p_days: days });
  if (error) {
    console.error("getTrafficBySeller failed:", error.message);
    return null;
  }
  return ((data ?? []) as Record<string, unknown>[])
    .map((row) => ({ ...toCounts(row), ownerId: row.owner_id as string, ads: Number(row.ads) || 0 }))
    .sort((a, b) => contactClicks(b) - contactClicks(a) || b.views - a.views);
}
