// src/app/api/cron/email-alerts/route.ts
// Sends the daily alert emails (src/lib/alerts.ts). Run by Vercel Cron
// with `Authorization: Bearer $CRON_SECRET`, like expire-listings, after
// the night's car import and the expiry job, so people hear about the
// morning's real stock. Three runs in a row (vercel.json): the later ones
// only do whoever an earlier one couldn't finish.

import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { sendAlerts } from "@/lib/alerts";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;
const STOP_AFTER_MS = 240_000;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await sendAlerts(createAdminClient(), Date.now() + STOP_AFTER_MS);
    console.log("email-alerts:", JSON.stringify(result));
    if (result.failed > 0) Sentry.captureMessage(`email-alerts: ${result.failed} failed: ${result.problem}`, "error");
    return NextResponse.json(result);
  } catch (error) {
    console.error("email-alerts failed:", error);
    Sentry.captureException(error);
    return NextResponse.json({ error: "Alerts failed" }, { status: 500 });
  }
}
