// src/app/admin/dealers/[id]/page.tsx
// One dealer in Admin → Dealers (2026-12-28): their cars (nightly import
// from a link, or a file), profile, sign-in, moving cars over from another
// account, and taking everything offline. See ../actions.ts.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { moveCars, saveFeed, setReportLink, setSignIn, takeCarsOffline, updateDealer, updateSocialNote } from "@/app/admin/dealers/actions";
import { Avatar } from "@/components/avatar";
import { adminButtonClass, adminInputClass } from "@/components/dealer-form-styles";
import { CopyLinkButton } from "@/components/copy-link-button";
import { DealerFields } from "@/components/dealer-form";
import { RefreshWhileRunning } from "@/components/refresh-while-running";
import type { ImportResult } from "@/lib/car-feed-import";
import { getDealer } from "@/lib/dealers";
import { isAdminRole } from "@/lib/roles";
import { SITE_URL } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { contactClicks, getSellerTraffic } from "@/lib/traffic";
import { whatsappLink } from "@/lib/whatsapp";

// "Save and import now" runs in the background of this page's request.
export const maxDuration = 300;

export const metadata: Metadata = {
  title: "Dealer",
  robots: { index: false, follow: false },
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Europe/Berlin",
});
const SOON_MS = 5 * 24 * 60 * 60 * 1000;

const quietButton =
  "rounded-md border border-ink px-5 py-2.5 text-sm font-semibold text-ink hover:bg-canvas-deep/50 disabled:cursor-not-allowed disabled:opacity-50";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 rounded-md border border-canvas-deep bg-paper p-6 max-sm:p-4">
      <h2 className="mb-3 font-display text-xl font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function ImportReport({ result, at }: { result: ImportResult; at: string | null }) {
  const when = at ? dateFormatter.format(new Date(at)) : "";
  if (!result.ok) {
    return (
      <p className="rounded-md border border-rust/40 bg-rust/10 p-3 text-sm text-rust">
        <strong>The last import failed ({when}).</strong> {result.error} The dealer&apos;s ads were left as they are.
      </p>
    );
  }
  const counts: [string, number][] = [
    ["new", result.created],
    ["updated", result.updated],
    ["back online", result.restored],
    ["taken offline (no longer in the file, or priced too low)", result.removed],
  ];
  return (
    <div className="rounded-md border border-canvas-deep bg-canvas/40 p-3 text-sm text-charcoal">
      <p className="font-semibold text-ink">
        Last import: {when}, {result.carsInFile} cars in the file
      </p>
      <p>{counts.filter(([, n]) => n > 0).map(([label, n]) => `${n} ${label}`).join(", ") || "Nothing changed"}</p>
      {result.notReached > 0 && <p className="mt-1">{result.notReached} cars didn&apos;t fit into this run. Start it again to load the rest.</p>}
      {result.removalHeldBack > 0 && (
        <p className="mt-1 font-semibold text-rust">
          {result.removalHeldBack} live cars are missing from the file or priced too low. That&apos;s more than half, so nothing was taken
          offline. Ask the dealer whether the file is complete.
        </p>
      )}
      {result.failed.length > 0 && <p className="mt-1 text-rust">Couldn&apos;t be saved: {result.failed.join(", ")}</p>}
      {result.invalid.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer font-semibold text-rust">{result.invalid.length} cars skipped because of their price or a mistake in the file</summary>
          <ul className="mt-1 list-disc pl-5">
            {result.invalid.map((car, index) => (
              <li key={index}>
                {car.id ?? "No stock number"}: {car.problems.join(" ")}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ error?: string; done?: string }>;

export default async function AdminDealerPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { error, done: doneText } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/sign-in?next=/admin/dealers/${id}`);
  const { data: viewer } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(viewer?.role)) redirect("/");

  const dealer = await getDealer(id);
  if (!dealer) notFound();
  // The "import has started" note has had its say once the result is there.
  const done = doneText?.startsWith("The import has started") && !dealer.importRunning ? undefined : doneText;

  const admin = createAdminClient();
  // eslint-disable-next-line react-hooks/purity -- server component, rendered per request
  const soon = new Date(Date.now() + SOON_MS).toISOString();
  const liveAds = () => supabase.from("listings").select("id", { count: "exact", head: true }).eq("owner_id", id).eq("status", "active");
  const [{ count: live }, { count: runningOut }, traffic, { data: account }, sources, { data: report }] = await Promise.all([
    liveAds(),
    liveAds().lte("expires_at", soon),
    getSellerTraffic(id, 30),
    admin.auth.admin.getUserById(id),
    accountsWithLoadedCars(id),
    admin.from("dealers").select("report_token").eq("id", id).maybeSingle(),
  ]);
  const reportUrl = report?.report_token ? `${SITE_URL}/traffic-report/${report.report_token}` : null;
  const reportMessage = `Hello, here you can see how often your cars are viewed on Milhaus and how often buyers contact you: ${reportUrl}`;
  const reportWhatsapp = whatsappLink(dealer.contactWhatsapp ?? dealer.contactPhone, reportMessage);
  const signInEmail = account?.user?.email ?? dealer.contactEmail;

  return (
    <main className="flex-1 py-12">
      {dealer.importRunning && <RefreshWhileRunning />}
      <div className="mx-auto max-w-[900px] px-8 max-sm:px-4">
        <Link href="/admin/dealers" className="mb-2 inline-block text-sm text-ink-soft hover:text-ink">
          ← Dealers
        </Link>
        <div className="mb-6 flex flex-wrap items-center gap-4">
          <Avatar name={dealer.name} photoUrl={dealer.photoUrl} size="md" square />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-3xl font-semibold text-ink">{dealer.name}</h1>
            <p className="text-sm text-ink-soft">
              {live ?? 0} live ads
              {traffic ? `. 30-day traffic: ${traffic.totals.views} views, ${contactClicks(traffic.totals)} contact clicks` : ""}
            </p>
          </div>
          {(live ?? 0) > 0 && (
            <Link href={`/sellers/${id}`} className={quietButton}>
              See public page
            </Link>
          )}
        </div>

        {(error || done) && (
          <p
            role="status"
            className={`mb-6 rounded-md border p-3 text-sm font-semibold ${
              error ? "border-rust/40 bg-rust/10 text-rust" : "border-olive/40 bg-olive/10 text-olive-deep"
            }`}
          >
            {error ?? done}
          </p>
        )}

        <Section title="Cars">
          {dealer.importRunning ? (
            <p className="mb-4 rounded-md border border-olive/40 bg-olive/10 p-3 text-sm font-semibold text-olive-deep">
              Import running. A large file with many new photos can take a few minutes.
            </p>
          ) : (
            dealer.importResult && (
              <div className="mb-4">
                <ImportReport result={dealer.importResult} at={dealer.importTriedAt} />
              </div>
            )
          )}
          <form action={saveFeed} className="flex flex-col gap-3">
            <input type="hidden" name="id" value={id} />
            <div>
              <label htmlFor="feedUrl" className="mb-1 block text-sm font-semibold text-ink">
                Link to their JSON file
              </label>
              <input id="feedUrl" name="feedUrl" type="url" defaultValue={dealer.feedUrl ?? ""} placeholder="https://…" className={adminInputClass} />
            </div>
            <label className="flex items-start gap-2.5 text-sm text-charcoal">
              <input type="checkbox" name="importOn" defaultChecked={dealer.importOn} className="mt-1 h-4 w-4" />
              Import every night. New cars go online, changed ones are updated, and cars no longer in the file go offline.
            </label>
            {/* Charlie, 2026-12-30: UCG's "In Recon" cars too. Only matters
                for DealerTeam files (src/lib/dealerteam-feed.ts). */}
            <label className="flex items-start gap-2.5 text-sm text-charcoal">
              <input
                type="checkbox"
                name="dealerTeamInRecon"
                defaultChecked={dealer.feedOptions.dealerTeamInRecon === true}
                className="mt-1 h-4 w-4"
              />
              <span>
                DealerTeam file: also load cars that are still <strong>In Recon</strong> (being prepared). Their ads say
                &ldquo;Coming soon&rdquo;, and many have no photos yet. Retail Ready cars are always loaded; cars on Sales
                Hold never are.
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" name="then" value="import" disabled={dealer.importRunning} className={adminButtonClass}>
                Save and import now
              </button>
              <button type="submit" name="then" value="save" className={quietButton}>
                Save
              </button>
            </div>
          </form>
          <div className="mt-5 border-t border-canvas-deep pt-4">
            <p className="mb-3 text-sm text-ink-soft">
              No link? Upload their JSON file instead. Each upload keeps its cars online for 30 days. Cars missing from a
              newer file stay online until you take them down.
            </p>
            {!dealer.importOn && (runningOut ?? 0) > 0 && (
              <p className="mb-3 text-sm font-semibold text-rust">
                {runningOut} ads run out within 5 days. Upload the current file to keep them online.
              </p>
            )}
            <Link href={`/post-car/bulk?dealer=${id}`} className={`${quietButton} inline-block`}>
              Upload a file
            </Link>
          </div>
        </Section>

        {sources.length > 0 && (
          <Section title="Move cars from another account">
            <p className="mb-3 max-w-[65ch] text-sm text-ink-soft">
              For cars loaded from this dealer&apos;s file into another account, such as yours. The ads keep their photos,
              links and dates; only the seller changes. Do this before the first import, or the cars appear twice.
            </p>
            <form action={moveCars} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={id} />
              <div>
                <label htmlFor="from" className="mb-1 block text-sm font-semibold text-ink">
                  Account they&apos;re in now
                </label>
                <select id="from" name="from" required defaultValue="" className={adminInputClass}>
                  <option value="" disabled>
                    Choose…
                  </option>
                  {sources.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.name}: {source.cars} cars from a file
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-start gap-2.5 text-sm text-charcoal">
                <input type="checkbox" name="sure" className="mt-1 h-4 w-4" />
                All of these cars belong to {dealer.name}. Cars posted one by one stay where they are.
              </label>
              <button type="submit" className={`${quietButton} self-start`}>
                Move the cars
              </button>
            </form>
          </Section>
        )}

        <Section title="Profile visitors see">
          <form action={updateDealer} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={id} />
            <DealerFields
              values={{
                name: dealer.name,
                email: dealer.contactEmail,
                phone: dealer.contactPhone,
                whatsapp: dealer.contactWhatsapp,
                website: dealer.websiteUrl,
                bio: dealer.bio,
                photoUrl: dealer.photoUrl,
                bannerUrl: dealer.bannerUrl,
              }}
            />
            <button type="submit" className={`${adminButtonClass} self-start`}>
              Save profile
            </button>
          </form>
        </Section>

        <Section title="Traffic report for the dealer">
          <p className="mb-3 max-w-[65ch] text-sm text-ink-soft">
            A private page with the views and contact clicks on their ads, always up to date. They need no sign-in, just the
            link. Nothing is sent by itself: you decide when they get it.
          </p>
          {reportUrl ? (
            <>
              <p className="mb-3 break-all rounded-md border border-canvas-deep bg-canvas/40 p-3 text-sm text-ink">{reportUrl}</p>
              <div className="flex flex-wrap items-center gap-3">
                <CopyLinkButton url={reportUrl} label="Copy link" className={adminButtonClass} />
                <a href={reportUrl} target="_blank" rel="noopener noreferrer" className={quietButton}>
                  Open report
                </a>
                {reportWhatsapp && (
                  <a href={reportWhatsapp} target="_blank" rel="noopener noreferrer" className={quietButton}>
                    Send by WhatsApp
                  </a>
                )}
                {dealer.contactEmail && (
                  <a href={`mailto:${dealer.contactEmail}?subject=${encodeURIComponent("Your traffic on Milhaus")}&body=${encodeURIComponent(reportMessage)}`} className={quietButton}>
                    Send by email
                  </a>
                )}
              </div>
              <form action={setReportLink} className="mt-4 flex flex-wrap gap-3">
                <input type="hidden" name="id" value={id} />
                <button type="submit" name="then" value="new" className="text-sm font-semibold text-ink-soft underline hover:text-ink">
                  Make a new link (the old one stops working)
                </button>
                <button type="submit" name="then" value="off" className="text-sm font-semibold text-ink-soft underline hover:text-rust">
                  Turn the link off
                </button>
              </form>
            </>
          ) : (
            <form action={setReportLink}>
              <input type="hidden" name="id" value={id} />
              <button type="submit" name="then" value="new" className={adminButtonClass}>
                Create report link
              </button>
            </form>
          )}
        </Section>

        <Section title="Dealer's own sign-in">
          <p className="mb-3 max-w-[65ch] text-sm text-ink-soft">
            {dealer.canSignIn
              ? `On. They go to milhaus.de/sign-in and enter ${signInEmail}; a code arrives by email, no password needed.`
              : `Off. When it's on, they can sign in with ${signInEmail}.`}{" "}
            They see only their own My listings page with their ads, profile and traffic, never Admin.
          </p>
          <form action={setSignIn}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="allow" value={dealer.canSignIn ? "no" : "yes"} />
            <button type="submit" className={quietButton}>
              {dealer.canSignIn ? "Turn sign-in off" : "Let them sign in"}
            </button>
          </form>
        </Section>

        <Section title="Permission and leaving">
          <p className="mb-4 text-sm text-ink-soft">
            Their OK to publish: {dealer.permissionNote} (noted {dateFormatter.format(new Date(dealer.permissionAt))})
          </p>
          <form action={updateSocialNote} className="mb-6 flex flex-col gap-2">
            <input type="hidden" name="id" value={id} />
            <label htmlFor="socialNote" className="text-sm font-semibold text-ink">
              Their written OK for photos on Milhaus&apos;s Instagram and Facebook: where is it saved?
            </label>
            <div className="flex flex-wrap gap-3">
              <input
                id="socialNote"
                name="socialNote"
                defaultValue={dealer.socialNote ?? ""}
                placeholder="Leave empty if they haven't agreed"
                className={`${adminInputClass} min-w-0 flex-1`}
              />
              <button type="submit" className={adminButtonClass}>
                Save
              </button>
            </div>
          </form>
          {(live ?? 0) > 0 && (
            <form action={takeCarsOffline} className="flex flex-col gap-3">
              <input type="hidden" name="id" value={id} />
              <label className="flex items-start gap-2.5 text-sm text-charcoal">
                <input type="checkbox" name="sure" className="mt-1 h-4 w-4" />
                Take all of this dealer&apos;s cars offline and turn the nightly import off.
              </label>
              <button type="submit" className="self-start rounded-md border border-rust px-5 py-2.5 text-sm font-semibold text-rust hover:bg-rust/10">
                Take cars offline
              </button>
            </form>
          )}
        </Section>
      </div>
    </main>
  );
}

/** Other accounts holding cars that came from a file, most first. */
async function accountsWithLoadedCars(dealerId: string): Promise<{ id: string; name: string; cars: number }[]> {
  const supabase = await createClient();
  const counts = new Map<string, number>();
  for (let start = 0; ; start += 1000) {
    const { data } = await supabase
      .from("listings")
      .select("owner_id")
      .eq("type", "car")
      .not("feed_id", "is", null)
      .neq("status", "draft")
      .neq("owner_id", dealerId)
      .order("id")
      .range(start, start + 999);
    for (const row of data ?? []) counts.set(row.owner_id as string, (counts.get(row.owner_id as string) ?? 0) + 1);
    if (!data || data.length < 1000) break;
  }
  if (counts.size === 0) return [];
  // Other dealers' cars are theirs; only accounts that aren't dealers here.
  const [{ data: people }, { data: dealers }] = await Promise.all([
    supabase.from("profiles").select("id, display_name, contact_email").in("id", [...counts.keys()]),
    supabase.from("dealers").select("id"),
  ]);
  const isDealer = new Set((dealers ?? []).map((row) => row.id as string));
  return (people ?? [])
    .filter((person) => !isDealer.has(person.id))
    .map((person) => ({
      id: person.id as string,
      name: [person.display_name, person.contact_email].filter(Boolean).join(", ") || "No name",
      cars: counts.get(person.id) ?? 0,
    }))
    .sort((a, b) => b.cars - a.cars);
}
