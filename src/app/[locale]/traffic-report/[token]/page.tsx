// src/app/[locale]/traffic-report/[token]/page.tsx
// A dealer's traffic report (the owner's side, 2026-12-30): the same
// numbers as "Your traffic" on My listings, opened with a private link from
// Admin → Dealers instead of signing in. The link is the key, so the page
// is kept out of search engines and doesn't pass its address on to other
// sites. Shows no contact details and nothing about visitors.

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { TrafficSection } from "@/components/traffic-section";
import { getSellerTraffic, trafficPeriod } from "@/lib/traffic";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Traffic report",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Params = Promise<{ token: string }>;
type SearchParams = Promise<{ traffic?: string }>;

export default async function TrafficReportPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const admin = createAdminClient();
  const { data: dealer } = await admin
    .from("dealers")
    .select("id, profile:profiles!dealers_id_fkey(display_name, photo_url)")
    .eq("report_token", token)
    .maybeSingle();
  if (!dealer) notFound();
  const profile = dealer.profile as unknown as { display_name: string | null; photo_url: string | null } | null;
  const name = profile?.display_name || "Milhaus";

  const [t, traffic, { data: ads }] = await Promise.all([
    getTranslations("Traffic"),
    getSellerTraffic(dealer.id as string, trafficPeriod((await searchParams).traffic), admin),
    admin.from("listings").select("id, type, title, city").eq("owner_id", dealer.id).eq("status", "active").order("created_at", { ascending: false }).limit(1000),
  ]);
  const paths: Record<string, string> = { car: "cars", rental: "listings", product: "products", service: "services" };

  return (
    <main className="flex-1 py-10 sm:py-14">
      <div className="mx-auto max-w-[820px] px-5 sm:px-8">
        <div className="mb-8 flex items-center gap-4">
          <Avatar name={name} photoUrl={profile?.photo_url} size="md" square />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl">{name}</h1>
            <p className="text-ink-soft">{t("reportSubhead", { count: ads?.length ?? 0 })}</p>
          </div>
        </div>
        {traffic ? (
          <TrafficSection
            traffic={traffic}
            path={`/traffic-report/${token}`}
            ads={(ads ?? []).map((ad) => ({ id: ad.id, href: `/${paths[ad.type] ?? "listings"}/${ad.id}`, name: ad.title, detail: ad.city ?? "" }))}
          />
        ) : (
          <p className="text-ink-soft">{t("reportUnavailable")}</p>
        )}
      </div>
    </main>
  );
}
