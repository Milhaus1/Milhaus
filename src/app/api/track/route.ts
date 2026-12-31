// src/app/api/track/route.ts
// Counts one view or click on an ad or event (2026-12-28), sent by
// TrafficTracker. Only a number goes up in the database; nothing about the
// visitor is kept. Who is signed in is looked at only to leave out an
// owner's or admin's own visits. Always answers 204: a visitor's browser
// has no use for an error here.

import { NextResponse, type NextRequest } from "next/server";
import { isBot } from "@/lib/bots";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { EVENT_TRAFFIC_EVENTS, TRAFFIC_EVENTS } from "@/lib/traffic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done;
  if (isBot(request.headers.get("user-agent"))) return done;

  const body = (await request.json().catch(() => null)) as { kind?: unknown; id?: unknown; event?: unknown } | null;
  if (!body || !["listing", "business", "event", "events"].includes(body.kind as string)) return done;
  const forEvents = body.kind === "event" || body.kind === "events";
  const onPage = body.kind === "events";
  if (!onPage && (typeof body.id !== "string" || !UUID.test(body.id))) return done;
  if (!((forEvents ? EVENT_TRAFFIC_EVENTS : TRAFFIC_EVENTS) as readonly unknown[]).includes(body.event)) return done;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const viewer = user?.id ?? null;
  const admin = createAdminClient();
  const { error } = forEvents
    ? await admin.rpc("record_event_traffic", { p_id: onPage ? null : body.id, p_event: body.event, p_viewer: viewer })
    : await admin.rpc("record_traffic", { p_kind: body.kind, p_id: body.id, p_event: body.event, p_viewer: viewer });
  if (error) console.error("track failed:", error.message);
  return done;
}
