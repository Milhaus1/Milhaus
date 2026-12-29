// src/app/admin/email-check/page.tsx
// Admin → Email check: shows whether the live site's two email settings
// (RESEND_API_KEY and EMAIL_FROM in Vercel) look right, and sends a test
// email with Resend's exact answer. Added 2026-11-17, the day after the
// handover, when consent and contact-form emails silently stopped and
// three rounds of guessing at Vercel's settings didn't find why (the
// suspect: an API key pasted into EMAIL_FROM). Charlie can use it on his own
// whenever emails seem to be missing. The key itself is never shown.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { sendSampleAlert, sendTestEmail } from "@/app/admin/email-check/actions";
import { sampleAlert } from "@/lib/alert-sample";
import { alertsPerDay } from "@/lib/alerts";
import { emailSettingsSummary } from "@/lib/email";
import { eventDay } from "@/lib/event-times";
import { isAdminRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Email check",
  robots: { index: false, follow: false },
};

function Row({ label, ok, children }: { label: string; ok: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-canvas-deep py-4 last:border-0 sm:flex-row sm:gap-6">
      <p className="w-48 shrink-0 font-mono text-xs uppercase tracking-wider text-ink-soft">{label}</p>
      <div className="text-sm text-charcoal">
        <span className={`mr-2 font-semibold ${ok ? "text-olive-deep" : "text-rust"}`}>{ok ? "✓ OK" : "✗ Needs fixing"}</span>
        {children}
      </div>
    </div>
  );
}

export default async function EmailCheckPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/email-check");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  const { sent, error } = await searchParams;
  const settings = emailSettingsSummary();
  // Alert emails (2026-12-29): how many go out, and what one looks like.
  const admin = createAdminClient();
  const [sample, { count: alertsOn }, { count: sentToday }] = await Promise.all([
    sampleAlert(),
    admin.from("saved_searches").select("id", { count: "exact", head: true }).eq("emails", true),
    admin.from("email_settings").select("user_id", { count: "exact", head: true }).eq("sent_on", eventDay(new Date())),
  ]);

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-3xl px-4 sm:px-8">
        <Link href="/admin" className="mb-2 inline-block text-sm text-ink-soft hover:text-ink">
          ← Admin
        </Link>
        <h1 className="mb-2 font-display text-3xl font-semibold text-ink">Email check</h1>
        <p className="mb-8 max-w-[60ch] text-ink-soft">
          The site sends its own emails — business consent requests, contact-form messages, expiry
          warnings — through Resend. If they seem to go missing, check here first. (Sign-in codes are
          sent by Supabase and are set up separately.)
        </p>

        {sent && (
          <p role="status" className="mb-6 rounded-md border border-olive/30 bg-olive/10 px-4 py-3 text-sm text-olive-deep">
            Test email sent to {sent}. Check that inbox (and its spam folder) in a minute.
          </p>
        )}
        {error && (
          <p role="alert" className="mb-6 rounded-md border border-rust/30 bg-rust/10 px-4 py-3 text-sm text-rust">
            The test email was not sent. {error}
          </p>
        )}

        <div className="mb-8 rounded-md border border-canvas-deep bg-paper px-5">
          <Row label="RESEND_API_KEY" ok={settings.keySet && settings.keyLooksRight}>
            {!settings.keySet
              ? "Not set. Add it in Vercel → Settings → Environment Variables, then redeploy."
              : settings.keyLooksRight
                ? `Set (${settings.keyLength} characters, starts with re_ as it should).`
                : "Set, but it doesn't look like a Resend key — it should start with re_ and have no spaces. Paste the key again."}
          </Row>
          <Row label="EMAIL_FROM" ok={settings.fromLooksRight}>
            {!settings.from ? (
              "Not set. In Vercel it should be exactly: Milhaus <info@milhaus.de> — then redeploy."
            ) : settings.from.startsWith("re_") ? (
              "This holds an API key, not a sender. Change it in Vercel to exactly: Milhaus <info@milhaus.de> — then redeploy."
            ) : (
              <>
                Currently <code className="rounded bg-canvas-deep/60 px-1">{settings.from}</code>
                {settings.fromLooksRight ? "." : " — it should be exactly: Milhaus <info@milhaus.de>. Change it in Vercel, then redeploy."}
              </>
            )}
          </Row>
        </div>

        <form action={sendTestEmail}>
          <button
            type="submit"
            className="rounded-md bg-ink px-5 py-2.5 text-sm font-semibold text-paper hover:bg-ink-soft"
          >
            Send a test email to info@milhaus.de
          </button>
        </form>

        <h2 className="mb-2 mt-12 font-display text-2xl font-semibold text-ink">Alert emails</h2>
        <p className="mb-4 max-w-[60ch] text-ink-soft">
          Visitors get these when something new fits a search they saved, or a saved ad gets cheaper.
          They go out once a day, around 7:30 in winter and 8:30 in summer.
        </p>
        <p className="mb-6 text-ink">
          <b>{alertsOn ?? 0}</b> saved searches with emails on. <b>{sentToday ?? 0}</b> of at most{" "}
          <b>{alertsPerDay()}</b> alert emails sent today.
        </p>
        {sample ? (
          <>
            <p className="mb-2 font-semibold text-ink">This is what one looks like. Subject: {sample.subject}</p>
            {/* sandbox: a picture of the email; its links go nowhere. */}
            <iframe
              title="Sample alert email"
              srcDoc={sample.html}
              sandbox=""
              className="mb-5 h-[900px] w-full rounded-2xl border border-canvas-deep bg-white"
            />
            <form action={sendSampleAlert}>
              <button type="submit" className="min-h-11 rounded-md bg-ink px-5 font-semibold text-paper hover:bg-ink-soft">
                Send this sample to {user.email}
              </button>
            </form>
          </>
        ) : (
          <p className="text-ink-soft">There are no live ads to show a sample with.</p>
        )}
      </div>
    </main>
  );
}
