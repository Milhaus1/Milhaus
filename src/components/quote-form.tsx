// src/components/quote-form.tsx
// Name, age, email and phone, sent to the bank or insurer someone picks for a
// car (the owner's side, 2026-12-30). Either Milhaus emails them, or the
// buyer opens a WhatsApp chat with the company, already written for them;
// then nothing passes through Milhaus at all.

"use client";

import { useTranslations } from "next-intl";
import { startTransition, useActionState, useRef, useState } from "react";
import { sendQuoteRequest } from "@/app/[locale]/cars/[id]/[service]/actions";
import type { FormResult } from "@/components/keep-form";
import { Link } from "@/i18n/navigation";
import type { QuoteService } from "@/lib/quote-partners";
import { WHATSAPP_LOGO_PATH, whatsappLink } from "@/lib/whatsapp";

type Partner = { id: string; name: string; note: string | null; whatsapp: string | null; privacyUrl: string | null };

const label = "mb-1.5 block font-semibold text-ink";
const input =
  "h-12 w-full rounded-xl border border-ink-soft/30 bg-white px-3.5 text-base text-ink placeholder:text-ink-soft/60 focus:border-ink focus:outline-2 focus:outline-ink";

export function QuoteForm({ carId, carFacts, service, partners }: { carId: string; carFacts: [string, string][]; service: QuoteService; partners: Partner[] }) {
  const t = useTranslations("QuotePage");
  const form = useRef<HTMLFormElement>(null);
  const [partnerId, setPartnerId] = useState(partners[0].id);
  const [result, submit, pending] = useActionState<FormResult, FormData>(sendQuoteRequest, null);
  const partner = partners.find((candidate) => candidate.id === partnerId) ?? partners[0];

  if (result?.done)
    return (
      <div role="status" className="mt-6 rounded-3xl bg-white p-6 shadow-[0_2px_14px_rgba(16,24,66,0.07)] sm:p-8">
        <h2 className="font-display text-2xl font-bold text-ink">{t("sentHeading")}</h2>
        <p className="mt-2 text-lg leading-snug text-ink-soft">{t("sentBody", { partner: partner.name })}</p>
        <Link href={`/cars/${carId}`} className="mt-6 inline-flex min-h-12 items-center rounded-full bg-brass px-7 font-semibold text-white hover:bg-brass-deep">
          {t("back")}
        </Link>
      </div>
    );

  function openWhatsapp() {
    // Whatever is filled in already; nothing is required here, the chat
    // itself tells the company who's writing.
    const data = new FormData(form.current!);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const buyer = (["name", "age", "phone", "email"] as const).filter(value).map((field) => `${t(field)}: ${value(field)}`);
    const facts = carFacts.map(([fact, detail]) => `${fact}: ${detail}`);
    const message = [t(`whatsapp_${service}`), buyer.join("\n"), facts.join("\n")].filter(Boolean).join("\n\n");
    const href = whatsappLink(partner.whatsapp, message);
    if (href) window.open(href, "_blank", "noopener,noreferrer");
  }

  return (
    <form
      ref={form}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => submit(data));
      }}
      className="mt-6 flex flex-col gap-5 rounded-3xl bg-white p-5 shadow-[0_2px_14px_rgba(16,24,66,0.07)] sm:p-8"
    >
      <input type="hidden" name="carId" value={carId} />
      {partners.length > 1 ? (
        <fieldset>
          <legend className={label}>{t("choose")}</legend>
          <div className="flex flex-col gap-2.5">
            {partners.map((option) => (
              <label
                key={option.id}
                className="flex min-h-14 cursor-pointer items-center gap-3.5 rounded-2xl border border-ink-soft/30 px-4 py-3 has-[:checked]:border-ink has-[:checked]:bg-canvas has-[:checked]:ring-1 has-[:checked]:ring-ink"
              >
                <input type="radio" name="partnerId" value={option.id} checked={option.id === partnerId} onChange={() => setPartnerId(option.id)} className="h-5 w-5 flex-none accent-ink" />
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{option.name}</span>
                  {option.note && <span className="block leading-snug text-ink-soft">{option.note}</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <div>
          <input type="hidden" name="partnerId" value={partner.id} />
          <p className="text-ink-soft">{t("goesTo")}</p>
          <p className="text-lg font-bold text-ink">{partner.name}</p>
          {partner.note && <p className="leading-snug text-ink-soft">{partner.note}</p>}
        </div>
      )}

      <div className="grid grid-cols-[1fr_5.5rem] gap-4 sm:gap-5">
        <div>
          <label htmlFor="name" className={label}>{t("name")}</label>
          <input id="name" name="name" required maxLength={120} autoComplete="name" className={input} />
        </div>
        <div>
          <label htmlFor="age" className={label}>{t("age")}</label>
          <input id="age" name="age" type="number" inputMode="numeric" min={18} max={110} required className={input} />
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className={label}>{t("email")}</label>
          <input id="email" name="email" type="email" required maxLength={200} autoComplete="email" className={input} />
        </div>
        <div>
          <label htmlFor="phone" className={label}>{t("phone")}</label>
          <input id="phone" name="phone" type="tel" required maxLength={40} autoComplete="tel" className={input} />
        </div>
      </div>
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="flex items-start gap-3 text-[0.98rem] leading-snug text-ink">
        <input id="agree" type="checkbox" name="agree" value="yes" required className="mt-0.5 h-5 w-5 flex-none accent-ink" />
        <label htmlFor="agree">
          {t("agree", { partner: partner.name })}{" "}
          {partner.privacyUrl && (
            <>
              <a href={partner.privacyUrl} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-brass underline">
                {t("theirPrivacy", { partner: partner.name })}
              </a>
              {" · "}
            </>
          )}
          <Link href="/privacy" target="_blank" className="font-semibold text-brass underline">
            {t("ourPrivacy")}
          </Link>
        </label>
      </div>

      {result?.error && !pending && (
        <p role="alert" className="rounded-xl bg-rust/10 px-4 py-3 text-rust">{result.error}</p>
      )}
      <button type="submit" disabled={pending} className="min-h-13 rounded-full bg-brass px-7 py-3 text-lg font-semibold text-white hover:bg-brass-deep disabled:opacity-60">
        {pending ? t("sending") : t("send")}
      </button>
      {whatsappLink(partner.whatsapp) && (
        <div className="border-t border-canvas-deep pt-5 text-center">
          <button type="button" onClick={openWhatsapp} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0B7A55] px-6 font-semibold text-white hover:bg-[#086144]">
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 flex-none" aria-hidden="true">
              <path d={WHATSAPP_LOGO_PATH} />
            </svg>
            {t("whatsappInstead")}
          </button>
          <p className="mt-2 text-[0.95rem] leading-snug text-ink-soft">{t("whatsappNote", { partner: partner.name })}</p>
        </div>
      )}
      <p className="text-[0.95rem] leading-snug text-ink-soft">{t("disclaimer")}</p>
    </form>
  );
}
