// src/app/[locale]/post-event/actions.ts
// Saves a visitor's "Add your event" (the owner's side, 2026-12-29). It's
// stored hidden and waits in Admin → Events until an admin approves it:
// the form is free and needs no account, so without a look first anyone
// could put anything on the site. info@milhaus.de gets an email each time.

"use server";

import { getTranslations } from "next-intl/server";
import type { FormResult } from "@/components/keep-form";
import { sendEmail } from "@/lib/email";
import { emailFrame, escapeHtml } from "@/lib/escape-html";
import { readEventInput } from "@/lib/event-input";
import { locateLater } from "@/lib/geocode";
import { SITE_URL } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { TRADER } from "@/lib/withdrawal-notice";

/** More than this waiting looks like a bot; stop taking new ones. */
const MAX_WAITING = 100;

export async function submitEvent(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const t = await getTranslations("PostEventPage");
  // Hidden field a person never sees: a bot that fills it is told "sent"
  // but nothing is stored.
  if (String(formData.get("website") ?? "").trim() !== "") return { done: true };

  const input = readEventInput(formData);
  if (!input.ok) return { error: t(`problem_${input.problem}`) };
  if (!input.row.organizer_url) return { error: t("problem_link") };

  const admin = createAdminClient();
  const { count } = await admin.from("events").select("id", { count: "exact", head: true }).eq("pending", true);
  if ((count ?? 0) >= MAX_WAITING) return { error: t("problem_full", { email: TRADER.email }) };

  const { data, error } = await admin
    .from("events")
    .insert({ ...input.row, pending: true, is_active: false })
    .select("id")
    .single();
  if (error || !data) {
    console.error("submitEvent failed:", error?.message);
    return { error: t("problem_full", { email: TRADER.email }) };
  }
  locateLater("events", data.id);

  // Best-effort: it's already waiting in Admin → Events.
  await sendEmail({
    to: TRADER.email,
    subject: `New event to approve: ${input.row.title}`,
    html: emailFrame(
      "Someone sent in an event",
      `<p style="margin:0 0 6px;font-weight:600;">${escapeHtml(input.row.title)}</p>
      <p style="margin:0 0 20px;">${escapeHtml([input.row.venue, input.row.city].filter(Boolean).join(", "))}<br>${escapeHtml(input.row.organizer_url)}</p>
      <a href="${SITE_URL}/admin/events" style="display:inline-block;background:#7B101A;color:#FBFAF6;padding:12px 24px;border-radius:6px;font-weight:600;text-decoration:none;">Open Admin → Events</a>`,
    ),
  });
  return { done: true };
}
