// src/components/offers-grid.tsx
// The banners on /offers with a filter by industry (the owner's side,
// 2026-12-31: there should be many more ads here later). With only a few ads
// there's no filter: "not another choice to make, we have five". It comes
// by itself from FILTER_FROM ads on, for the industries that have one. The
// last spot is always free: it leads to /advertise.

"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { SpecialOfferCard } from "@/components/special-offer-card";
import { Link } from "@/i18n/navigation";
import { AD_INDUSTRIES } from "@/lib/ad-banner";
import type { AdSlot } from "@/lib/ad-slots";

const FILTER_FROM = 12;

export function OffersGrid({ offers }: { offers: AdSlot[] }) {
  const t = useTranslations("OffersPage");
  const tIndustry = useTranslations("AdIndustries");
  const params = useSearchParams();
  const industries = AD_INDUSTRIES.filter((industry) => offers.length >= FILTER_FROM && offers.some((offer) => offer.industry === industry));
  const chosen = industries.find((industry) => industry === params.get("type")) ?? null;
  const shown = chosen ? offers.filter((offer) => offer.industry === chosen) : offers;

  function choose(industry: string | null) {
    // In the address, so the list is the same after coming back to it.
    window.history.replaceState(null, "", `${window.location.pathname}${industry ? `?type=${industry}` : ""}`);
  }

  return (
    <>
      {industries.length > 1 && (
        <div
          role="group"
          aria-label={t("filterLabel")}
          className="-mx-5 mb-6 flex gap-2.5 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 [&::-webkit-scrollbar]:hidden"
        >
          {[null, ...industries].map((industry) => (
            <button
              key={industry ?? "all"}
              type="button"
              aria-pressed={chosen === industry}
              onClick={() => choose(industry)}
              className={`min-h-11 flex-none rounded-full px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                chosen === industry ? "bg-ink text-white" : "bg-white text-ink shadow-[0_1px_6px_rgba(16,24,66,0.1)] hover:bg-canvas-deep"
              }`}
            >
              {industry ? tIndustry(industry) : t("all")}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-7">
        {shown.map((offer, index) => (
          <SpecialOfferCard key={offer.id} offer={offer} priority={index < 2} />
        ))}
        <Link
          href="/advertise"
          className="flex aspect-[2/1] flex-col items-center justify-center gap-1 self-start rounded-[20px] border-2 border-dashed border-ink/25 p-5 text-center text-ink hover:border-ink"
        >
          <span className="font-display text-[clamp(1.2rem,2.2vw,1.65rem)] font-bold leading-tight">{t("yourAd")}</span>
          <span className="text-ink-soft">{t("yourAdBody")}</span>
          <span className="mt-3 inline-flex min-h-11 items-center rounded-full bg-brass px-6 font-semibold text-white">{t("yourAdCta")}</span>
        </Link>
      </div>
    </>
  );
}
