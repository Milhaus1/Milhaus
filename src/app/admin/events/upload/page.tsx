// src/app/admin/events/upload/page.tsx
// Admin → Events → Upload a file: many events at once, written by Claude
// (the owner's side, 2026-12-29). See src/lib/event-upload.ts.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventUpload } from "@/components/event-upload";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Upload events", robots: { index: false, follow: false } };

export default async function UploadEventsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/events/upload");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[900px] px-5 sm:px-8">
        <Link href="/admin/events" className="mb-2 inline-flex min-h-11 items-center text-ink-soft hover:text-ink">
          ← Events
        </Link>
        <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Upload events</h1>
        <p className="mb-8 max-w-[60ch] text-ink-soft">
          Claude looks for events and writes a file, you upload it here. Events that are already on the site are
          skipped, and each one gets the picture for its type.
        </p>
        <EventUpload />
      </div>
    </main>
  );
}
