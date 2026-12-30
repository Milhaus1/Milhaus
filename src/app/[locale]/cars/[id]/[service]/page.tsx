// src/app/[locale]/cars/[id]/[service]/page.tsx
// The short form behind "Get pre-approved", "Get an insurance quote" and
// "Get a cost estimate" on a car's page (the owner's side, 2026-12-30). A
// page of its own, not a pop-up (Charlie's rule).

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { QuoteForm } from "@/components/quote-form";
import { Link } from "@/i18n/navigation";
import { getListingById, getSellerProfile } from "@/lib/listings";
import { formatMileage } from "@/lib/mileage";
import { carFacts } from "@/lib/quote-message";
import { getActiveQuotePartners, isQuoteService } from "@/lib/quote-partners";

type Params = Promise<{ id: string; service: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { service } = await params;
  const t = await getTranslations("QuotePage");
  return { title: isQuoteService(service) ? t(`heading_${service}`) : undefined, robots: { index: false, follow: false } };
}

export default async function QuotePage({ params }: { params: Params }) {
  const { id, service } = await params;
  if (!isQuoteService(service)) notFound();
  const [car, active] = await Promise.all([getListingById(id), getActiveQuotePartners()]);
  const partners = active.filter((partner) => partner.service === service);
  if (!car || car.type !== "car" || car.status !== "active" || partners.length === 0) notFound();

  const [t, seller] = await Promise.all([getTranslations("QuotePage"), getSellerProfile(car.ownerId)]);
  const name = [car.year, car.make, car.model].filter(Boolean).join(" ");
  const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(car.priceEurMonth);

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-[680px] px-5 py-6 sm:px-8 lg:py-10">
        <Link href={`/cars/${car.id}`} className="mb-3 inline-flex min-h-11 items-center font-medium text-ink-soft hover:text-ink">
          ← {t("back")}
        </Link>
        <h1 className="font-display text-[clamp(1.8rem,7vw,2.5rem)] font-bold leading-tight tracking-tight text-ink">{t(`heading_${service}`)}</h1>
        <p className="mt-2 text-lg leading-snug text-ink-soft">{t(`intro_${service}`)}</p>

        <div className="mt-6 flex items-center gap-4 rounded-3xl bg-white p-3 pr-5 shadow-[0_2px_14px_rgba(16,24,66,0.07)]">
          {car.photos[0] && (
            <span className="relative h-20 w-28 flex-none overflow-hidden rounded-2xl bg-canvas-deep sm:h-24 sm:w-36">
              <Image src={car.photos[0]} alt="" fill sizes="150px" className="object-cover" />
            </span>
          )}
          <span className={`min-w-0 ${car.photos[0] ? "" : "p-2"}`}>
            <span className="block text-lg font-bold leading-snug text-ink">{name}</span>
            <span className="block text-ink-soft">{[price, car.mileageKm != null ? formatMileage(car.mileageKm) : null].filter(Boolean).join(" · ")}</span>
          </span>
        </div>

        <QuoteForm
          carId={car.id}
          carFacts={await carFacts(car, seller?.displayName ?? null, await getLocale())}
          service={service}
          // Not their email address.
          partners={partners.map(({ id: partnerId, name: partnerName, note, whatsapp, privacyUrl }) => ({ id: partnerId, name: partnerName, note, whatsapp, privacyUrl }))}
        />
      </div>
    </main>
  );
}
