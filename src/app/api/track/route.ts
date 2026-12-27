// src/app/api/track/route.ts
// Counts one view or contact click on an ad (2026-12-28), sent by
// TrafficTracker. Only a number goes up in the database; nothing about the
// visitor is kept. Who is signed in is looked at only to leave out an
// owner's or admin's own visits. Always answers 204: a visitor's browser
// has no use for an error here.

import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { TRAFFIC_EVENTS } from "@/lib/traffic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Crawlers that run JavaScript and would otherwise count as visitors. */
const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|monitor/i;

export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done;
  if (BOTS.test(request.headers.get("user-agent") ?? "bot")) return done;

  const body = (await request.json().catch(() => null)) as { kind?: unknown; id?: unknown; event?: unknown } | null;
  if (!body || (body.kind !== "listing" && body.kind !== "business")) return done;
  if (typeof body.id !== "string" || !UUID.test(body.id)) return done;
  if (!(TRAFFIC_EVENTS as readonly unknown[]).includes(body.event)) return done;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await createAdminClient().rpc("record_traffic", {
    p_kind: body.kind,
    p_id: body.id,
    p_event: body.event,
    p_viewer: user?.id ?? null,
  });
  if (error) console.error("track failed:", error.message);
  return done;
}
