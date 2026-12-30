// src/app/[locale]/cars/[id]/[service]/actions.ts
// Sends a buyer's request to the bank or insurer they picked, with the
// car's details (the owner's side, 2026-12-30). Name, age, email and phone go
// into that one email and are stored nowhere: the lead belongs to the
// company, not to Milhaus. Replying to the email reaches the buyer.

"use server";

import { createHmac } from "node:crypto";
import { getTranslations } from "next-intl/server";
import type { FormResult } from "@/components/keep-form";
import { trySendEmail } from "@/lib/email";
import { emailFrame, escapeHtml } from "@/lib/escape-html";
import { getListingById, getSellerProfile } from "@/lib/listings";
import { carFacts } from "@/lib/quote-message";
import { getActiveQuotePartners, type QuoteService } from "@/lib/quote-partners";
import { createAdminClient } from "@/lib/supabase/admin";

// The form is free and needs no account, so these keep a bot from flooding
// a company or using up the site's daily emails (src/lib/alerts.ts).
const MAX_PER_DAY = 60;
const MAX_PER_PERSON_PER_DAY = 6;

const SUBJECT: Record<QuoteService, string> = {
  finance: "Pre-approval request",
  insurance: "Insurance quote request",
  cost: "Cost estimate request",
};

const ASK: Record<QuoteService, string> = {
  finance: "I'm looking to finance this car.",
  insurance: "I'm looking to insure this car.",
  cost: "I'd like a cost estimate for this car.",
};

export async function sendQuoteRequest(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const t = await getTranslations("QuotePage");
  const text = (name: string, max: number) => String(formData.get(name) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  // Hidden field a person never sees; a bot is told "sent".
  if (text("website", 10)) return { done: true };

  const name = text("name", 120);
  const email = text("email", 200).toLowerCase();
  const phone = text("phone", 40);
  const age = Number(text("age", 3));
  if (name.length < 2) return { error: t("problemName") };
  // Loans and car insurance are for adults.
  if (!Number.isInteger(age) || age < 18 || age > 110) return { error: t("problemAge") };
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(email)) return { error: t("problemEmail") };
  if (phone.replace(/\D/g, "").length < 6) return { error: t("problemPhone") };
  if (formData.get("agree") !== "yes") return { error: t("problemAgree") };

  const [car, partners] = await Promise.all([getListingById(text("carId", 60)), getActiveQuotePartners()]);
  const partner = partners.find((candidate) => candidate.id === formData.get("partnerId"));
  if (!car || car.type !== "car" || car.status !== "active" || !partner) return { error: t("problemGone") };

  const admin = createAdminClient();
  const contactHash = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").update(email).digest("hex");
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [everyone, person, sameCar] = await Promise.all([
    admin.from("quote_requests").select("id", { count: "exact", head: true }).gte("created_at", since),
    admin.from("quote_requests").select("id", { count: "exact", head: true }).gte("created_at", since).eq("contact_hash", contactHash),
    admin
      .from("quote_requests")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since)
      .eq("contact_hash", contactHash)
      .eq("partner_id", partner.id)
      .eq("listing_id", car.id),
  ]);
  const problem = everyone.error ?? person.error ?? sameCar.error;
  if (problem) {
    console.error("sendQuoteRequest failed:", problem.message);
    return { error: t("problemSend", { partner: partner.name }) };
  }
  // Pressed twice, or sent again after "back": they have it already.
  if ((sameCar.count ?? 0) > 0) return { done: true };
  if ((everyone.count ?? 0) >= MAX_PER_DAY || (person.count ?? 0) >= MAX_PER_PERSON_PER_DAY) return { error: t("problemBusy") };

  // Counted before sending, so many at once can't slip past the limit.
  const { data: counted, error } = await admin
    .from("quote_requests")
    .insert({ partner_id: partner.id, listing_id: car.id, contact_hash: contactHash })
    .select("id")
    .single();
  if (error || !counted) {
    console.error("sendQuoteRequest failed:", error?.message);
    return { error: t("problemSend", { partner: partner.name }) };
  }

  const carName = [car.year, car.make, car.model].filter(Boolean).join(" ");
  const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(car.priceEurMonth);
  const rows = (pairs: [string, string][]) =>
    pairs
      .map(
        ([label, value]) =>
          `<tr><td style="padding:5px 16px 5px 0;color:#2C345E;vertical-align:top;white-space:nowrap;">${label}</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(value)}</td></tr>`,
      )
      .join("");
  const table = (pairs: [string, string][]) => `<table role="presentation" style="border-collapse:collapse;font-size:14px;">${rows(pairs)}</table>`;
  const seller = await getSellerProfile(car.ownerId);
  const facts = await carFacts(car, seller?.displayName ?? null, "en");

  // In the buyer's own words, short, then the facts (the owner's side,
  // 2026-12-30). English: it goes to companies that work with Americans.
  const sent = await trySendEmail({
    to: partner.email,
    replyTo: email,
    subject: `${SUBJECT[partner.service]}: ${carName}, ${price} (Milhaus)`,
    html: emailFrame(
      SUBJECT[partner.service],
      `<p style="margin:0 0 18px;font-size:16px;">Hello,<br><br>${ASK[partner.service]} Please contact me.</p>
      ${table([
        ["Name", name],
        ["Age", String(age)],
        ["Phone", phone],
        ["Email", email],
      ])}
      <h2 style="margin:22px 0 6px;font-size:16px;color:#101842;">The car</h2>
      ${table(facts)}
      <p style="margin:22px 0 0;font-size:12px;color:#2C345E;">Sent through Milhaus. Reply to this email to reach the buyer, who agreed to be contacted by you about this request. Please use their details for this request only.</p>`,
    ),
  });
  if (!sent.ok) {
    // Nothing reached the company: let them try again.
    await admin.from("quote_requests").delete().eq("id", counted.id);
    return { error: t("problemSend", { partner: partner.name }) };
  }
  return { done: true };
}
