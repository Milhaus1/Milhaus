// src/lib/alert-email.ts
// What an alert email looks like (2026-12-29). One email holds everything
// new for one person: new ads for each saved search, then price drops and
// ads that are gone from their favorites.
//
// Kept plain on purpose, so it reads as service and not as advertising:
// says exactly what's new in the subject line, real photos and facts, no
// exclamation marks, no "deals". Laid out with tables and inline styles
// because Outlook ignores anything newer. Everything people typed is
// escaped, and photos go through our own image address, so an ad can't
// put its own code or a foreign image into someone's inbox.
//
// Every email says why it was sent, how to stop it (no sign-in needed) and
// who sent it. A plain-text version goes with it; mail programs count its
// absence as a sign of spam.

import { getTranslations } from "next-intl/server";
import { escapeHtml } from "@/lib/escape-html";
import { isPriceOnRequest } from "@/lib/home-price";
import { formatMileage } from "@/lib/mileage";
import { describeSearch, searchPath, type SearchFilters, type SearchKind } from "@/lib/saved-search";
import { SITE_URL } from "@/lib/site-url";
import type { Listing } from "@/lib/types";
import { TRADER } from "@/lib/withdrawal-notice";

/** Ads shown per search; the rest are behind "See all". */
const SHOWN = 5;

export type AlertContent = {
  searches: { id: string; kind: SearchKind; filters: SearchFilters; listings: Listing[] }[];
  drops: { listing: Listing; before: number }[];
  gone: { title: string }[];
};

const NAVY = "#101842";
const SOFT = "#4A5072";
const RED = "#7B101A";
const FONT = "font-family:Montserrat,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;";

export function unsubscribePage(token: string, language: string, searchId?: string): string {
  return `${SITE_URL}${language === "de" ? "/de" : ""}/unsubscribe?t=${token}${searchId ? `&s=${searchId}` : ""}`;
}

export async function alertEmail(content: AlertContent, language: "en" | "de", token: string) {
  const [t, tSearch, tAmenity, tCard] = await Promise.all([
    getTranslations({ locale: language, namespace: "AlertEmail" }),
    getTranslations({ locale: language, namespace: "SavedSearch" }),
    getTranslations({ locale: language, namespace: "Amenities" }),
    getTranslations({ locale: language, namespace: "ListingCard" }),
  ]);
  const describe = (kind: SearchKind, filters: SearchFilters) =>
    describeSearch(kind, filters, tSearch as (key: string) => string, tAmenity as (key: string) => string);
  const url = (path: string) => `${SITE_URL}${language === "de" ? "/de" : ""}${path}`;
  const money = (listing: Listing, amount: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: listing.type === "rental" ? "EUR" : "USD",
      maximumFractionDigits: 0,
    }).format(amount);

  const page = (listing: Listing) =>
    url(`/${listing.type === "car" ? "cars" : listing.type === "product" ? "products" : "listings"}/${listing.id}`);
  const price = (listing: Listing) => {
    if (listing.type !== "rental") return money(listing, listing.priceEurMonth);
    if (isPriceOnRequest(listing.priceEurMonth)) return tCard("priceOnRequest");
    const per = listing.offerType === "sale" ? "" : ` ${listing.offerType === "temporary" ? tCard("perNight") : tCard("perMonth")}`;
    return money(listing, listing.priceEurMonth) + per;
  };
  const facts = (listing: Listing) =>
    [
      listing.type === "car" && listing.mileageKm != null && formatMileage(listing.mileageKm),
      listing.type === "car" && listing.transmission && tSearch(listing.transmission),
      listing.type === "rental" && listing.bedrooms != null && `${listing.bedrooms} ${tCard("bed")}`,
      listing.type === "rental" && listing.sizeSqm != null && `${listing.sizeSqm} m²`,
      listing.city,
    ]
      .filter(Boolean)
      .join(" · ");

  // ---- the subject says what's inside
  const newCount = content.searches.reduce((sum, search) => sum + search.listings.length, 0);
  const firstNew = content.searches[0]?.listings[0];
  const firstDrop = content.drops[0];
  const subject = (
    newCount === 1
      ? t("subjectOneNew", { title: firstNew.title, price: price(firstNew) })
      : newCount > 1
        ? content.searches.length === 1
          ? t("subjectNew", { count: newCount, search: describe(content.searches[0].kind, content.searches[0].filters) })
          : t("subjectNewSeveral", { count: newCount })
        : content.drops.length === 1
          ? t("subjectDrop", { title: firstDrop.listing.title, price: price(firstDrop.listing) })
          : content.drops.length > 1
            ? t("subjectDrops", { count: content.drops.length })
            : content.gone.length === 1
              ? t("subjectGone", { title: content.gone[0].title })
              : t("subjectGoneSeveral", { count: content.gone.length })
  )
    .replace(/\s+/g, " ")
    .slice(0, 150);

  // ---- html
  const adHtml = (listing: Listing, before?: number) => {
    const photo = listing.photos[0];
    const link = page(listing);
    const image = photo
      ? `<img src="${escapeHtml(`${SITE_URL}/_next/image?url=${encodeURIComponent(photo)}&w=384&q=75`)}" width="168" alt="${escapeHtml(listing.title)}" style="display:block;width:168px;max-width:100%;height:auto;border-radius:10px;border:0;">`
      : `<div style="max-width:168px;height:72px;border-radius:10px;background:#E6E1D2;"></div>`;
    return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;"><tr>
        <td width="38%" valign="top" style="max-width:168px;padding:0 16px 0 0;"><a href="${link}" style="text-decoration:none;">${image}</a></td>
        <td valign="top" style="${FONT}font-size:14px;line-height:1.45;color:${SOFT};">
          <a href="${link}" style="color:${NAVY};text-decoration:none;font-size:16px;font-weight:600;line-height:1.3;">${escapeHtml(listing.title)}</a>
          <div style="margin:5px 0 3px;color:${NAVY};font-size:17px;font-weight:700;">${escapeHtml(price(listing))}${
            before ? ` <span style="font-size:14px;font-weight:400;color:${SOFT};text-decoration:line-through;">${money(listing, before)}</span>` : ""
          }</div>
          ${escapeHtml(facts(listing))}
        </td>
      </tr></table>`;
  };
  const heading = (text: string) =>
    `<h2 style="${FONT}margin:0 0 4px;font-size:19px;line-height:1.3;font-weight:700;color:${NAVY};">${escapeHtml(text)}</h2>`;
  const divider = `<div style="height:1px;background:#E6E1D2;margin:10px 0 24px;font-size:0;line-height:0;">&nbsp;</div>`;

  const blocks = [
    ...content.searches.map((search) => {
      const all = url(searchPath(search.kind, search.filters));
      return `
      ${heading(t("newHeading", { count: search.listings.length }))}
      <p style="${FONT}margin:0 0 16px;font-size:14px;line-height:1.5;color:${SOFT};">${escapeHtml(describe(search.kind, search.filters))}</p>
      ${search.listings.slice(0, SHOWN).map((listing) => adHtml(listing)).join("")}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 12px;"><tr><td style="border-radius:999px;background:${RED};">
        <a href="${escapeHtml(all)}" style="${FONT}display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;">${escapeHtml(
          search.listings.length > SHOWN ? t("seeAllCount", { count: search.listings.length }) : t("seeAll"),
        )}</a></td></tr></table>
      <p style="${FONT}margin:0 0 14px;font-size:13px;"><a href="${unsubscribePage(token, language, search.id)}" style="color:${SOFT};">${escapeHtml(t("stopThis"))}</a></p>`;
    }),
    ...(content.drops.length > 0
      ? [`${heading(t("dropHeading"))}<div style="height:14px;font-size:0;">&nbsp;</div>${content.drops.map(({ listing, before }) => adHtml(listing, before)).join("")}`]
      : []),
    ...(content.gone.length > 0
      ? [
          `${heading(t("goneHeading"))}
      <p style="${FONT}margin:8px 0 14px;font-size:15px;line-height:1.6;color:${SOFT};">${content.gone.map(({ title }) => escapeHtml(title)).join("<br>")}</p>`,
        ]
      : []),
  ];

  const stopAll = unsubscribePage(token, language);
  const manage = url("/favorites");
  const sender = `${TRADER.tradingAs} · ${TRADER.name} · ${TRADER.street}, ${TRADER.city}, ${TRADER.country[language]}`;
  const small = `${FONT}margin:0 0 8px;font-size:12.5px;line-height:1.6;color:${SOFT};`;
  const smallLink = (href: string, text: string) => `<a href="${href}" style="color:${NAVY};text-decoration:underline;">${escapeHtml(text)}</a>`;

  const html = `<!DOCTYPE html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#F8F7F2;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(t("preview"))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8F7F2;"><tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;">
    <tr><td style="background:${NAVY};border-radius:16px 16px 0 0;padding:20px 26px;">
      <a href="${url("/")}" style="${FONT}font-size:20px;font-weight:600;letter-spacing:4px;color:#F8F7F2;text-decoration:none;"><img src="${SITE_URL}/brand/milhaus-logo-cream-red-horizontal.png" width="170" alt="MILHAUS" style="display:block;width:170px;height:auto;border:0;"></a>
    </td></tr>
    <tr><td style="background:#FFFFFF;border-radius:0 0 16px 16px;padding:28px 26px 16px;text-align:left;">
      ${blocks.join(divider)}
    </td></tr>
    <tr><td style="padding:22px 26px;text-align:left;">
      <p style="${small}">${escapeHtml(t("why"))}</p>
      <p style="${small}">${smallLink(stopAll, t("unsubscribe"))} &nbsp;·&nbsp; ${smallLink(manage, t("manage"))}</p>
      <p style="${small}">${escapeHtml(sender)}<br>${smallLink(url("/impressum"), "Impressum")} &nbsp;·&nbsp; ${smallLink(url("/privacy"), t("privacy"))}</p>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  // ---- plain text
  const adText = (listing: Listing, before?: number) =>
    `- ${listing.title}\n  ${price(listing)}${before ? ` (${t("was", { price: money(listing, before) })})` : ""}, ${facts(listing)}\n  ${page(listing)}`;
  const text = [
    ...content.searches.map((search) =>
      [
        `${t("newHeading", { count: search.listings.length })}\n${describe(search.kind, search.filters)}`,
        ...search.listings.slice(0, SHOWN).map((listing) => adText(listing)),
        `${t("seeAll")}: ${url(searchPath(search.kind, search.filters))}\n${t("stopThis")}: ${unsubscribePage(token, language, search.id)}`,
      ].join("\n\n"),
    ),
    ...(content.drops.length > 0 ? [[t("dropHeading"), ...content.drops.map(({ listing, before }) => adText(listing, before))].join("\n\n")] : []),
    ...(content.gone.length > 0 ? [`${t("goneHeading")}\n${content.gone.map(({ title }) => `- ${title}`).join("\n")}`] : []),
    `${t("why")}\n${t("unsubscribe")}: ${stopAll}\n${t("manage")}: ${manage}\n\n${sender}`,
  ].join("\n\n---\n\n");

  return { subject, html, text };
}
