// src/app/admin/dealers/page.tsx
// Admin → Dealers (2026-12-28, Charlie's side: "run their inventory ads
// from my admin account"): every dealer set up here, with their live cars
// and how the last import went. The work is on each dealer's own page.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { type Dealer, getDealers } from "@/lib/dealers";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Dealers",
  robots: { index: false, follow: false },
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Europe/Berlin",
});

function importStatus(dealer: Dealer): { text: string; problem: boolean } {
  if (dealer.importRunning) return { text: "Import running", problem: false };
  if (dealer.importResult && !dealer.importResult.ok) return { text: "Last import failed", problem: true };
  if (dealer.importOkAt) {
    const when = dateFormatter.format(new Date(dealer.importOkAt));
    return { text: `${dealer.importOn ? "Nightly import on" : "Nightly import off"}, last ${when}`, problem: false };
  }
  return { text: dealer.importOn ? "Nightly import on" : "Nightly import off", problem: false };
}

export default async function AdminDealersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/dealers");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  const dealers = await getDealers();
  const live = await Promise.all(
    dealers.map(async (dealer) => {
      const { count } = await supabase
        .from("listings")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", dealer.id)
        .eq("status", "active");
      return count ?? 0;
    }),
  );

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[900px] px-8 max-sm:px-4">
        <Link href="/admin" className="mb-2 inline-block text-sm text-ink-soft hover:text-ink">
          ← Admin
        </Link>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Dealers</h1>
            <p className="max-w-[60ch] text-ink-soft">
              Dealers whose ads you run for them. Their ads show them as the seller, and enquiries go straight to them.
            </p>
          </div>
          <Link href="/admin/dealers/new" className="rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper hover:bg-brass-deep">
            Add dealer
          </Link>
        </div>
        {dealers.length === 0 ? (
          <p className="rounded-md border border-canvas-deep bg-paper p-6 text-ink-soft">No dealers yet. Add the first one to load their cars.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {dealers.map((dealer, index) => {
              const status = importStatus(dealer);
              return (
                <li key={dealer.id}>
                  <Link
                    href={`/admin/dealers/${dealer.id}`}
                    className="flex flex-wrap items-center gap-4 rounded-md border border-canvas-deep bg-paper p-4 hover:border-ink"
                  >
                    <Avatar name={dealer.name} photoUrl={dealer.photoUrl} size="md" square />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{dealer.name}</span>
                      <span className={`block text-sm ${status.problem ? "font-semibold text-rust" : "text-ink-soft"}`}>{status.text}</span>
                    </span>
                    <span className="text-sm text-ink-soft">
                      <strong className="text-lg text-ink">{live[index]}</strong> live ads
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
