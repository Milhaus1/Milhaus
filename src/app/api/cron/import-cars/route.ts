// src/app/api/cron/import-cars/route.ts
// Nightly car import for every dealer who has it switched on in Admin →
// Dealers (2026-12-27 for one dealer; for all of them since 2026-12-28).
// Run by Vercel Cron with `Authorization: Bearer $CRON_SECRET`, like
// expire-listings.
//
// It runs every 15 minutes between 03:00 and 06:00 UTC (vercel.json)
// rather than once, because one dealer's file and photos can fill a whole
// run: each run takes the next dealers still to do (dueDealers), and does
// nothing once all are done. Results are shown on the dealer's page;
// problems also go to Sentry, since nobody is watching when this runs.

import * as Sentry from "@sentry/nextjs";
import { NextResponse, type NextRequest } from "next/server";
import { claimImport, dueDealers, runImport } from "@/lib/dealers";
import { createAdminClient } from "@/lib/supabase/admin";

// A ~50 MB download plus the new cars' photos.
export const maxDuration = 300;
/** No new car is saved after this long (one car's photos can take over a
 * minute), and no further dealer is started after START_BEFORE_MS. */
const STOP_AFTER_MS = 200_000;
const START_BEFORE_MS = 60_000;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const admin = createAdminClient();
  const results: Record<string, unknown> = {};
  try {
    for (const dealerId of await dueDealers(admin)) {
      if (Date.now() - startedAt > START_BEFORE_MS) break;
      const feedUrl = await claimImport(admin, dealerId);
      if (!feedUrl) continue;
      const result = await runImport(admin, dealerId, feedUrl, startedAt + STOP_AFTER_MS);
      results[dealerId] = result;
      if (!result.ok) {
        Sentry.captureMessage(`import-cars ${dealerId}: ${result.error}`, "error");
      } else if (result.removalHeldBack > 0 || result.failed.length > 0) {
        Sentry.captureMessage(
          `import-cars ${dealerId}: ${result.failed.length} failed, ${result.removalHeldBack} removals held back`,
          "warning",
        );
      }
    }
    console.log("import-cars:", JSON.stringify(results));
    return NextResponse.json({ results });
  } catch (error) {
    console.error("import-cars failed:", error);
    Sentry.captureException(error);
    return NextResponse.json({ error: "Import failed" }, { status: 500 });
  }
}
