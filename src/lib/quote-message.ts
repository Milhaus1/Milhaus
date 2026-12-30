// src/lib/quote-message.ts
// The car's details as a bank or insurer needs them, taken from the ad: the
// buyer types only name, age, email and phone (the owner's side,
// 2026-12-30: "the simplest possible way"). The email and the WhatsApp
// message both use this list. Only what the ad really says is included.

import { getTranslations } from "next-intl/server";
import { carHighlights } from "@/lib/car-highlights";
import { CAR_BODY_TYPE_LABELS, type CarBodyTypeKey } from "@/lib/car-body-types";
import type { SellerProfile } from "@/lib/listings";
import { formatMileage } from "@/lib/mileage";
import { SITE_URL } from "@/lib/site-url";
import type { Listing } from "@/lib/types";

export async function carFacts(car: Listing, seller: SellerProfile | null, locale: string): Promise<[string, string][]> {
  const [t, detail, card] = await Promise.all([
    getTranslations({ locale, namespace: "QuotePage" }),
    getTranslations({ locale, namespace: "CarDetail" }),
    getTranslations({ locale, namespace: "CarCard" }),
  ]);
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const seen = carHighlights(car);
  const facts: [string, string | null | undefined][] = [
    [t("factCar"), car.title],
    // The bank needs to know who sells it (the owner's side, 2026-12-30).
    // Without a name in their profile, the contact the ad shows anyway.
    [t(seller?.sellerType === "business" ? "factDealer" : "factSeller"), seller?.displayName || seller?.contactEmail || seller?.contactPhone],
    [detail("factYear"), car.year?.toString()],
    [t("factMake"), car.make],
    [t("factModel"), car.model],
    [t("factMileage"), car.mileageKm != null ? formatMileage(car.mileageKm, true) : null],
    [t("factPrice"), usd.format(car.priceEurMonth)],
    [t("factFullPrice"), car.outTheDoorPrice != null ? usd.format(car.outTheDoorPrice) : null],
    [detail("factCondition"), car.condition === "new" ? detail("conditionNew") : car.condition === "used" ? detail("conditionUsed") : null],
    [detail("factBodyType"), car.bodyType ? (CAR_BODY_TYPE_LABELS[car.bodyType as CarBodyTypeKey] ?? car.bodyType) : null],
    [detail("factPower"), seen.power],
    [detail("factFuel"), seen.fuel && detail(`fuel_${seen.fuel}`)],
    [detail("factTransmission"), car.transmission && card(car.transmission === "automatic" ? "automatic" : "manual")],
    [detail("factDrive"), seen.drive && detail(`drive_${seen.drive}`)],
    [detail("factSpec"), car.usSpec == null ? null : card(car.usSpec ? "usSpec" : "euSpec")],
    [t("factLocation"), car.city],
    [t("factLink"), `${SITE_URL}/cars/${car.id}`],
  ];
  return facts.filter((fact): fact is [string, string] => !!fact[1]);
}
