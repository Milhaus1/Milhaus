// src/lib/quote-partners.ts
// The banks and insurers behind "Get pre-approved" and "Get an insurance
// quote" on a car's page (the owner's side, 2026-12-30). The owner keeps
// them in Admin → Finance & insurance; a button only shows while there's an
// active company for it.
//
// Milhaus passes the request on and nothing more: no advice, no rates, no
// decision (arranging loans or insurance needs a licence in Germany).
// Server only: a company's address isn't sent to the browser.

import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";

export const QUOTE_SERVICES = ["finance", "insurance", "cost"] as const;
export type QuoteService = (typeof QUOTE_SERVICES)[number];

export function isQuoteService(value: unknown): value is QuoteService {
  return (QUOTE_SERVICES as readonly unknown[]).includes(value);
}

export type QuotePartner = {
  id: string;
  service: QuoteService;
  name: string;
  email: string;
  whatsapp: string | null;
  note: string | null;
  privacyUrl: string | null;
  isActive: boolean;
};

export async function getQuotePartners(): Promise<QuotePartner[]> {
  const { data, error } = await createAdminClient().from("quote_partners").select("*").order("created_at");
  if (error) {
    // The car page works without its buttons.
    console.error("getQuotePartners failed:", error.message);
    return [];
  }
  return data.map((row) => ({
    id: row.id,
    service: row.service,
    name: row.name,
    email: row.email,
    whatsapp: row.whatsapp,
    note: row.note,
    privacyUrl: row.privacy_url,
    isActive: row.is_active,
  }));
}

export const getActiveQuotePartners = cache(async () => (await getQuotePartners()).filter((partner) => partner.isActive));
