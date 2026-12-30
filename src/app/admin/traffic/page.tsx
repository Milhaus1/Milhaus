// src/app/admin/traffic/page.tsx
// Admin → Traffic (2026-12-28): views and contact clicks per seller for
// the last 7 or 30 days, the same numbers each seller sees in My listings.
// For talking to dealers about what Milhaus brings them.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { contactClicks, getTrafficBySeller, TRAFFIC_PERIODS, trafficPeriod } from "@/lib/traffic";

export const metadata: Metadata = {
  title: "Traffic",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ traffic?: string }>;

export default async function AdminTrafficPage({ searchParams }: { searchParams: SearchParams }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/traffic");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  const days = trafficPeriod((await searchParams).traffic);
  const rows = await getTrafficBySeller(days);
  const names = new Map<string, string>();
  if (rows && rows.length > 0) {
    const { data } = await supabase
      .from("profiles")
      .select("id, display_name, contact_email")
      .in("id", rows.map((row) => row.ownerId));
    for (const p of data ?? []) names.set(p.id, p.display_name || p.contact_email || "No name");
  }

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[900px] px-8">
        <Link href="/admin" className="mb-2 inline-block text-sm text-ink-soft hover:text-ink">
          ← Admin
        </Link>
        <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Traffic</h1>
        <p className="mb-6 max-w-[65ch] text-ink-soft">
          How often each seller&apos;s ads were viewed, and how often someone tapped a contact button. A click doesn&apos;t
          show whether they sent a message. Not counted: search engines, visitors who declined on the cookie banner, and visits by
          the seller or by admins. One person opening three ads is three views. Until December 30, 2026 only visitors who had
          accepted the cookie banner were counted, so earlier numbers are too low. The &quot;Views&quot; in the listings on the
          main Admin page are something else: the total since the ad was posted, which until then included search engines.
        </p>
        <div className="mb-5 flex gap-2">
          {TRAFFIC_PERIODS.map((period) => (
            <Link
              key={period}
              href={`/admin/traffic?traffic=${period}`}
              aria-current={period === days ? "true" : undefined}
              className={`rounded-md border border-ink px-4 py-2.5 text-sm font-semibold ${
                period === days ? "bg-ink text-paper" : "text-ink hover:bg-canvas-deep/50"
              }`}
            >
              Last {period} days
            </Link>
          ))}
        </div>
        {rows === null ? (
          <p className="text-sm text-rust">The numbers can&apos;t be loaded right now.</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink-soft">Nothing counted yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-canvas-deep bg-paper">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-right text-ink-soft">
                  <th scope="col" className="w-[30%] px-3 py-3 text-left font-semibold">Seller</th>
                  {["Ads visited", "Views", "Clicks", "WhatsApp", "Email", "Phone", "Website"].map((label) => (
                    <th key={label} scope="col" className="px-3 py-3 font-semibold">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.ownerId} className="text-right tabular-nums">
                    <th scope="row" className="border-t border-canvas-deep px-3 py-3 text-left font-semibold text-ink">
                      <Link href={`/sellers/${row.ownerId}`} className="hover:underline">
                        {names.get(row.ownerId) ?? "No name"}
                      </Link>
                    </th>
                    <td className="border-t border-canvas-deep px-3 py-3">{row.ads}</td>
                    <td className="border-t border-canvas-deep px-3 py-3 font-semibold text-ink">{row.views.toLocaleString("en-US")}</td>
                    <td className="border-t border-canvas-deep px-3 py-3 font-semibold text-ink">{contactClicks(row)}</td>
                    <td className="border-t border-canvas-deep px-3 py-3">{row.whatsapp}</td>
                    <td className="border-t border-canvas-deep px-3 py-3">{row.email}</td>
                    <td className="border-t border-canvas-deep px-3 py-3">{row.phone}</td>
                    <td className="border-t border-canvas-deep px-3 py-3">{row.website}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
