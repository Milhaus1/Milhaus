// src/app/[locale]/cars/[id]/[service]/actions.ts
// Sends a buyer's request to the bank or insurer they picked, with the
// car's details (the owner's side, 2026-12-30). Name, email and phone go
// into that one email and are stored nowhere: the lead belongs to the
// company, not to Milhaus. Replying to the email reaches the buyer.

"use server";

import { createHmac } from "node:crypto";
import { getTranslations } from "next-intl/server";
import type { FormResult } from "@/components/keep-form";
import { trySendEmail } from "@/lib/email";
import { emailFrame, escapeHtml } from "@/lib/escape-html";
import { getListingById } from "@/lib/listings";
import { formatMileage } from "@/lib/mileage";
import { getActiveQuotePartners, type QuoteService } from "@/lib/quote-partners";
import { SITE_URL } from "@/lib/site-url";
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

export async function sendQuoteRequest(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const t = await getTranslations("QuotePage");
  const text = (name: string, max: number) => String(formData.get(name) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  // Hidden field a person never sees; a bot is told "sent".
  if (text("website", 10)) return { done: true };

  const name = text("name", 120);
  const email = text("email", 200).toLowerCase();
  const phone = text("phone", 40);
  const message = String(formData.get("message") ?? "").trim().slice(0, 1000);
  if (name.length < 2) return { error: t("problemName") };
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
  const url = `${SITE_URL}/cars/${car.id}`;
  const rows = (pairs: [string, string | null | undefined][]) =>
    pairs
      .filter(([, value]) => value)
      .map(
        ([label, value]) =>
          `<tr><td style="padding:5px 16px 5px 0;color:#2C345E;vertical-align:top;white-space:nowrap;">${label}</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(value!).replace(/\n/g, "<br>")}</td></tr>`,
      )
      .join("");
  const heading = (words: string) => `<h2 style="margin:22px 0 6px;font-size:16px;color:#101842;">${words}</h2>`;

  const sent = await trySendEmail({
    to: partner.email,
    replyTo: email,
    subject: `${SUBJECT[partner.service]}: ${carName}, ${price} (Milhaus)`,
    html: emailFrame(
      SUBJECT[partner.service],
      `<p style="margin:0;">A buyer on Milhaus asked you to contact them about this car. You can reply to this email to reach them.</p>
      ${heading("The buyer")}
      <table role="presentation" style="border-collapse:collapse;font-size:14px;">${rows([
        ["Name", name],
        ["Email", email],
        ["Phone", phone],
        ["Message", message],
      ])}</table>
      ${heading("The car")}
      <table role="presentation" style="border-collapse:collapse;font-size:14px;">${rows([
        ["Car", car.title || carName],
        ["Price", price],
        ["Year", car.year != null ? String(car.year) : null],
        ["Mileage", car.mileageKm != null ? formatMileage(car.mileageKm, true) : null],
        ["Transmission", car.transmission],
        ["Spec", car.usSpec === true ? "US spec" : car.usSpec === false ? "EU spec" : null],
        ["Location", car.city],
      ])}</table>
      <p style="margin:22px 0 0;"><a href="${url}" style="display:inline-block;background:#7B101A;color:#FBFAF6;padding:12px 24px;border-radius:6px;font-weight:600;text-decoration:none;">See the car</a></p>
      <p style="margin:22px 0 0;font-size:12px;color:#2C345E;">The buyer agreed on Milhaus to be contacted by you about this request. Please use their details for this request only.</p>`,
    ),
  });
  if (!sent.ok) {
    // Nothing reached the company: let them try again.
    await admin.from("quote_requests").delete().eq("id", counted.id);
    return { error: t("problemSend", { partner: partner.name }) };
  }
  return { done: true };
}
