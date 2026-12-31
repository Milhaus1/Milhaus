// src/lib/event-traffic.ts
// The numbers in Admin → Events (the owner's side, 2026-12-31): is the
// Events page worth the work? Counting is TrafficTracker → /api/track →
// record_event_traffic() (migration 20261231120000_add_event_traffic).

import { createClient } from "@/lib/supabase/server";
import type { TrafficPeriod } from "@/lib/traffic";

export const EVENT_CLICKS = ["website", "calendar", "directions"] as const;
type Clicks = Record<(typeof EVENT_CLICKS)[number], number>;

export type EventTraffic = {
  /** First counted day, null while nothing has been counted. */
  firstDay: string | null;
  pageViews: number;
  eventViews: number;
  clicks: Clicks;
  /** The same number of days before, or null while there's nothing to
   * compare with yet. */
  previous: { pageViews: number; eventViews: number; clicks: number } | null;
  /** By event id, since counting began. */
  byEvent: Map<string, Clicks & { views: number }>;
};

export const allClicks = (clicks: Clicks) => clicks.website + clicks.calendar + clicks.directions;

const toClicks = (row: Record<string, unknown>): Clicks => ({
  website: Number(row.website) || 0,
  calendar: Number(row.calendar) || 0,
  directions: Number(row.directions) || 0,
});

/** Null if it can't be read: the page then leaves the numbers out. */
export async function getEventTraffic(days: TrafficPeriod): Promise<EventTraffic | null> {
  const supabase = await createClient();
  const [totals, perEvent] = await Promise.all([
    supabase.rpc("event_traffic_totals", { p_days: days }).single(),
    supabase.rpc("event_traffic_per_event"),
  ]);
  const error = totals.error ?? perEvent.error;
  if (error) {
    console.error("getEventTraffic failed:", error.message);
    return null;
  }
  const row = totals.data as Record<string, unknown>;
  const firstDay = (row.first_day as string | null) ?? null;
  const comparable = firstDay !== null && Date.now() - Date.parse(firstDay) >= 2 * days * 86_400_000;
  return {
    firstDay,
    pageViews: Number(row.page_views) || 0,
    eventViews: Number(row.event_views) || 0,
    clicks: toClicks(row),
    previous: comparable
      ? { pageViews: Number(row.prev_page_views) || 0, eventViews: Number(row.prev_event_views) || 0, clicks: Number(row.prev_clicks) || 0 }
      : null,
    byEvent: new Map(((perEvent.data ?? []) as Record<string, unknown>[]).map((e) => [e.event_id as string, { ...toClicks(e), views: Number(e.views) || 0 }])),
  };
}
