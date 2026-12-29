// src/app/api/unsubscribe/route.ts
// The address behind Gmail's and Yahoo's own "Unsubscribe" button (the
// List-Unsubscribe headers, RFC 8058): they send a POST, and every alert
// email stops at once, with no sign-in. Opening the address in a browser
// (GET) changes nothing and leads to the page with a button, because
// mail scanners open every link in an email by themselves.

import { NextResponse, type NextRequest } from "next/server";
import { stopAllAlerts } from "@/lib/alerts";
import { requestOrigin } from "@/lib/request-origin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  try {
    await stopAllAlerts(createAdminClient(), request.nextUrl.searchParams.get("t") ?? "");
    // The same answer for an unknown link, so links can't be guessed at.
    return new NextResponse(null, { status: 200 });
  } catch (error) {
    console.error("unsubscribe failed:", error);
    return new NextResponse(null, { status: 500 });
  }
}

export function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(`${requestOrigin(request)}/unsubscribe?t=${encodeURIComponent(token)}`);
}
