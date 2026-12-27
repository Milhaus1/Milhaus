// src/app/api/cron/import-cars/route.ts
// Daily automatic car import (2026-12-27), run by Vercel Cron (see
// vercel.json) with `Authorization: Bearer $CRON_SECRET`, like
// expire-listings. The work is in src/lib/car-feed-import.ts. The answer
// says what was done and is written to the Vercel log; problems also go
// to Sentry, since nobody is watching when this runs.

import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { importCarFeed } from "@/lib/car-feed-import";
import { createAdminClient } from "@/lib/supabase/admin";

// A ~50 MB download plus the new cars' photos.
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const feedUrl = process.env.CAR_FEED_URL;
  const ownerEmail = process.env.CAR_FEED_OWNER_EMAIL;
  // Not set up: nothing to do, and not an error.
  if (!feedUrl || !ownerEmail) {
    return NextResponse.json({ skipped: "CAR_FEED_URL or CAR_FEED_OWNER_EMAIL is not set" });
  }

  try {
    const result = await importCarFeed(createAdminClient(), feedUrl, ownerEmail);
    console.log("import-cars:", JSON.stringify(result));
    if (!result.ok) {
      Sentry.captureMessage(`import-cars: ${result.error}`, "error");
      return NextResponse.json(result, { status: 502 });
    }
    if (result.removalHeldBack > 0 || result.failed.length > 0) {
      Sentry.captureMessage(
        `import-cars: ${result.failed.length} failed, ${result.removalHeldBack} removals held back`,
        "warning",
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("import-cars failed:", error);
    Sentry.captureException(error);
    return NextResponse.json({ error: "Import failed" }, { status: 500 });
  }
}
