// src/app/admin/partners/page.tsx
// Admin → Finance & insurance (the owner's side, 2026-12-30): the
// companies a buyer's request goes to from a car's page.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { deletePartner, savePartner, setPartnerActive } from "@/app/admin/partners/actions";
import { KeepForm } from "@/components/keep-form";
import { getQuotePartners, QUOTE_SERVICES, type QuotePartner, type QuoteService } from "@/lib/quote-partners";
import { isAdminRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Finance & insurance" };

const SERVICES: Record<QuoteService, string> = {
  finance: "Get pre-approved (bank)",
  insurance: "Get an insurance quote",
  cost: "Get a cost estimate",
};
const label = "mb-1 block font-semibold text-ink";
const input = "h-12 w-full rounded-md border border-ink-soft/30 bg-white px-3.5 text-base text-ink focus:border-ink focus:outline-2 focus:outline-ink";
const button = "min-h-11 rounded-md border border-ink/40 px-4 font-semibold text-ink hover:border-ink";

function PartnerForm({ partner }: { partner?: QuotePartner }) {
  const key = partner?.id ?? "new";
  return (
    <KeepForm action={savePartner} submitLabel={partner ? "Save" : "Add company"} busyLabel="Saving…" className="flex flex-col gap-4">
      {partner && <input type="hidden" name="id" value={partner.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`service-${key}`} className={label}>Button on the car page</label>
          <select id={`service-${key}`} name="service" defaultValue={partner?.service ?? "finance"} className={input}>
            {QUOTE_SERVICES.map((service) => (
              <option key={service} value={service}>{SERVICES[service]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`name-${key}`} className={label}>Company name</label>
          <input id={`name-${key}`} name="name" required maxLength={120} defaultValue={partner?.name} className={input} />
        </div>
        <div>
          <label htmlFor={`email-${key}`} className={label}>Email for the requests</label>
          <input id={`email-${key}`} name="email" type="email" required maxLength={200} defaultValue={partner?.email} className={input} />
        </div>
        <div>
          <label htmlFor={`whatsapp-${key}`} className={label}>WhatsApp <span className="font-normal text-ink-soft">(optional)</span></label>
          <input id={`whatsapp-${key}`} name="whatsapp" maxLength={40} placeholder="+49 151 2345678" defaultValue={partner?.whatsapp ?? ""} className={input} />
        </div>
        <div>
          <label htmlFor={`note-${key}`} className={label}>Short line about them <span className="font-normal text-ink-soft">(optional)</span></label>
          <input id={`note-${key}`} name="note" maxLength={200} placeholder="e.g. Answers within one working day" defaultValue={partner?.note ?? ""} className={input} />
        </div>
        <div>
          <label htmlFor={`privacy-${key}`} className={label}>Their privacy page <span className="font-normal text-ink-soft">(link)</span></label>
          <input id={`privacy-${key}`} name="privacyUrl" maxLength={500} placeholder="www.example.de/privacy" defaultValue={partner?.privacyUrl ?? ""} className={input} />
        </div>
      </div>
    </KeepForm>
  );
}

export default async function AdminPartnersPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/partners");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  const { done } = await searchParams;
  // eslint-disable-next-line react-hooks/purity -- a server page, rendered once per visit
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [partners, { data: requests }] = await Promise.all([
    getQuotePartners(),
    createAdminClient().from("quote_requests").select("partner_id").gte("created_at", since).limit(10_000),
  ]);
  const sent = (id: string) => (requests ?? []).filter((request) => request.partner_id === id).length;

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[900px] px-5 sm:px-8">
        <Link href="/admin" className="mb-2 inline-flex min-h-11 items-center text-ink-soft hover:text-ink">← Admin</Link>
        <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Finance &amp; insurance</h1>
        <p className="mb-6 max-w-[65ch] text-ink-soft">
          These companies get the requests people send from a car&apos;s page. A button only shows on the cars while there&apos;s a
          company for it. With several, the buyer picks one. Names, emails and phone numbers go to the company and aren&apos;t kept here.
        </p>
        {done && <p role="status" className="mb-6 rounded-md bg-olive/10 px-4 py-3 font-medium text-olive-deep">{done === "deleted" ? "Deleted." : "Saved."}</p>}

        {partners.map((partner) => (
          <section key={partner.id} className="mb-4 rounded-2xl border border-canvas-deep bg-paper p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-ink">
                  {partner.name}
                  {!partner.isActive && <span className="ml-2 rounded-full bg-canvas-deep px-3 py-1 text-sm font-semibold text-ink-soft">Paused</span>}
                </h2>
                <p className="text-ink-soft [overflow-wrap:anywhere]">{SERVICES[partner.service]} · {partner.email}{partner.whatsapp && ` · WhatsApp ${partner.whatsapp}`}</p>
                <p className="text-ink-soft">{sent(partner.id)} {sent(partner.id) === 1 ? "request" : "requests"} by email in the last 30 days</p>
                {!partner.privacyUrl && <p className="mt-1 font-medium text-rust">Please add the link to their privacy page.</p>}
              </div>
              <form action={setPartnerActive}>
                <input type="hidden" name="id" value={partner.id} />
                <input type="hidden" name="active" value={String(!partner.isActive)} />
                <button type="submit" className={button}>{partner.isActive ? "Pause" : "Show again"}</button>
              </form>
            </div>
            <details className="mt-3">
              <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-brass">Change or delete</summary>
              <div className="pt-2">
                <PartnerForm partner={partner} />
                <form action={deletePartner} className="mt-4 border-t border-canvas-deep pt-4">
                  <input type="hidden" name="id" value={partner.id} />
                  <button type="submit" className="min-h-11 font-semibold text-rust underline">Delete {partner.name}</button>
                </form>
              </div>
            </details>
          </section>
        ))}

        <section className="mt-8 rounded-2xl border border-canvas-deep bg-paper p-5 sm:p-7">
          <h2 className="mb-4 font-display text-xl font-bold text-ink">Add a company</h2>
          {/* key: empty again after one was added. */}
          <PartnerForm key={partners.length} />
        </section>
      </div>
    </main>
  );
}
