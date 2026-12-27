// src/app/[locale]/businesses/[id]/page.tsx
// A business's own profile page — Charlie's ask, modeled on a LinkedIn-
// style layout: a wide cover/hero image with the logo overlapping it
// like a profile picture, name and category below, then a promotion
// callout, the full description, tags, and the social-links row. Public,
// no sign-in wall, same as /sellers/[id] and every listing detail page.

import { getLocale, getTranslations } from "next-intl/server";
import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ContactLink, DetailColumns, DetailIconSvg, SidebarBox, SidebarRows } from "@/components/detail-layout";
import { PostSections } from "@/components/post-sections";
import { TrafficTracker } from "@/components/traffic-tracker";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { Link } from "@/i18n/navigation";
import { BUSINESS_CATEGORY_LABELS, BUSINESS_TAG_LABELS, type BusinessTagKey } from "@/lib/businesses";
import { getActiveBusinesses, getBusiness } from "@/lib/businesses-queries";
import { DEFAULT_RADIUS_KM, isNearBase } from "@/lib/bases";
import { SITE_URL } from "@/lib/site-url";
import { whatsappLink } from "@/lib/whatsapp";

const COVER_GRADIENT = "linear-gradient(135deg,#C3B79D,#8C9873)";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const business = await getBusiness(id);
  if (!business) return { title: "Business not found", robots: { index: false, follow: false } };

  const description =
    business.description ?? `${BUSINESS_CATEGORY_LABELS[business.category]} in ${business.city}.`;
  return pageMetadata({
    locale: await getLocale(),
    path: `/businesses/${business.id}`,
    title: business.name,
    description,
    images: business.coverImageUrl ? [business.coverImageUrl] : undefined,
  });
}


export default async function BusinessProfilePage({ params }: { params: Params }) {
  const { id } = await params;
  const business = await getBusiness(id);
  if (!business) notFound();
  const t = await getTranslations("BusinessDetail");
  const whatsappHref = whatsappLink(business.whatsappNumber);
  const anchor = business.base;
  const nearby = (await getActiveBusinesses())
    .filter((other) => other.id !== business.id)
    .filter((other) =>
      anchor ? isNearBase(other, anchor, DEFAULT_RADIUS_KM) : other.city.toLowerCase() === business.city.toLowerCase(),
    )
    .slice(0, 3);

  // Structured data for search/AI answer engines — directly matches
  // Charlie's own stated AEO target ("military friendly business
  // Stuttgart"): LocalBusiness is the schema.org type built for exactly
  // this query shape.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: business.name,
    description: business.description || undefined,
    url: `${SITE_URL}/businesses/${business.id}`,
    image: business.coverImageUrl || business.logoUrl || undefined,
    telephone: business.phone || undefined,
    address: { "@type": "PostalAddress", addressLocality: business.city, addressCountry: "DE" },
    aggregateRating:
      business.rating != null
        ? {
            "@type": "AggregateRating",
            ratingValue: business.rating,
            reviewCount: business.reviewCount ?? 1,
          }
        : undefined,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Milhaus", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Services", item: `${SITE_URL}/services` },
      { "@type": "ListItem", position: 3, name: business.name, item: `${SITE_URL}/businesses/${business.id}` },
    ],
  };

  return (
    <main className="flex-1 pb-14">
      <TrafficTracker kind="business" id={business.id} />
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      {business.coverImageUrl ? (
        <div className="relative h-56 w-full sm:h-72">
          <Image src={business.coverImageUrl} alt="" fill sizes="100vw" className="object-cover" priority />
        </div>
      ) : (
        <div className="h-56 w-full sm:h-72" style={{ background: COVER_GRADIENT }} />
      )}

      {/* Charlie's mockup layout (2026-12-14): name, tags and special
          offer on the left, a "Contact …" box on the right (straight after
          the name on a phone), then About us | Services | How to book and
          more businesses near the same base. */}
      <div className="mx-auto max-w-[1120px] px-8">
        <div className="flex items-end gap-4">
          {business.logoUrl ? (
            <Image
              src={business.logoUrl}
              alt={`${business.name} logo`}
              width={112}
              height={112}
              className="relative z-10 -mt-12 h-24 w-24 flex-shrink-0 rounded-md border-4 border-paper bg-paper object-contain shadow-md sm:h-28 sm:w-28"
            />
          ) : (
            <div className="relative z-10 -mt-12 flex h-24 w-24 flex-shrink-0 items-center justify-center rounded-md border-4 border-paper bg-ink font-display text-3xl font-semibold text-paper shadow-md sm:h-28 sm:w-28">
              {business.name.charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        <DetailColumns
          header={
            <div>
              <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{business.name}</h1>
              <p className="mt-1 text-ink-soft">
                {BUSINESS_CATEGORY_LABELS[business.category]} · {business.city}
                {business.base ? ` · ${t("near", { base: business.base })}` : ""}
              </p>
              {business.rating != null && (
                <p className="mt-1 font-mono text-sm text-brass-deep">
                  ★ {business.rating.toFixed(1)}
                  {business.reviewCount != null && <span className="text-ink-soft"> ({business.reviewCount} reviews)</span>}
                </p>
              )}
              {business.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {business.tags.map((tag: BusinessTagKey) => (
                    <span
                      key={tag}
                      className="rounded-[3px] bg-olive/15 px-2 py-0.5 font-mono text-[0.68rem] font-semibold uppercase tracking-wider text-olive-deep"
                    >
                      {BUSINESS_TAG_LABELS[tag]}
                    </span>
                  ))}
                </div>
              )}
              {business.promotion && (
                <div className="mt-4 flex items-start gap-2.5 rounded-md border-l-4 border-brass bg-brass/10 px-4 py-3">
                  <DetailIconSvg icon="tag" className="mt-0.5 h-4.5 w-4.5 text-brass-deep" />
                  <div>
                    <p className="font-body text-[0.66rem] font-semibold uppercase tracking-wider text-brass-deep/80">{t("specialOffer")}</p>
                    <p className="font-semibold text-brass-deep">{business.promotion}</p>
                  </div>
                </div>
              )}
            </div>
          }
          sidebar={
            <SidebarBox>
              <p className="font-body text-[0.68rem] font-semibold uppercase tracking-wider text-ink-soft/75">
                {t("contactHeading", { name: business.name })}
              </p>
              <div className="mt-3 flex flex-col gap-2.5">
                {whatsappHref && <WhatsAppButton href={whatsappHref} label={t("whatsappButton")} fullWidth />}
                {business.phone && (
                  <ContactLink icon="phone" href={`tel:${business.phone.replace(/[^+\d]/g, "")}`}>
                    {t("call")}
                  </ContactLink>
                )}
                {business.websiteUrl && (
                  <ContactLink icon="globe" href={business.websiteUrl} external>
                    {t("website")}
                  </ContactLink>
                )}
                {business.instagramUrl && (
                  <ContactLink icon="instagram" href={business.instagramUrl} external>
                    Instagram
                  </ContactLink>
                )}
                {business.facebookUrl && (
                  <ContactLink icon="facebook" href={business.facebookUrl} external>
                    Facebook
                  </ContactLink>
                )}
              </div>
              <SidebarRows
                rows={[
                  [t("area"), business.city],
                  [t("nearestBase"), business.base],
                ]}
              />
              <p className="mt-3 text-center text-xs text-ink-soft">{t("foundOnMilhaus")}</p>
            </SidebarBox>
          }
        >
          {/* About us / Services / How to book (Charlie's layout email,
              2026-12-14). Older profiles have only About us. How to book
              repeats the WhatsApp button, as in the mockup. */}
          <PostSections
            showAllLabel={t("showAll")}
            sections={[
              { icon: "people", heading: t("sectionAbout"), text: business.description },
              { icon: "briefcase", heading: t("sectionServices"), text: business.servicesText },
              {
                icon: "calendar",
                heading: t("sectionHowToBook"),
                text: business.howToBook,
                footer:
                  business.howToBook && whatsappHref ? <WhatsAppButton href={whatsappHref} label={t("whatsappButton")} /> : undefined,
              },
            ]}
          />

          <Link href="/services" className="mt-6 inline-block text-sm text-ink-soft hover:text-ink">
            {t("backToBusinesses")}
          </Link>
        </DetailColumns>

        {/* "More military-friendly businesses near …" — up to 3 others at
            the same base (within 50 km, or listed under it), as in the
            mockup. */}
        {nearby.length > 0 && (
          <section className="mt-12 border-t border-canvas-deep pt-8">
            <h2 className="mb-4 font-body text-[0.72rem] font-semibold uppercase tracking-wider text-ink-soft/80">
              {t("moreNear", { base: business.base ?? business.city })}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {nearby.map((other) => (
                <Link
                  key={other.id}
                  href={`/businesses/${other.id}`}
                  className="flex gap-3 rounded-md border border-canvas-deep bg-paper p-4 transition-shadow hover:shadow-[0_8px_20px_rgba(27,42,58,0.08)]"
                >
                  {other.logoUrl ? (
                    <Image src={other.logoUrl} alt="" width={44} height={44} className="h-11 w-11 flex-shrink-0 rounded-md border border-canvas-deep bg-paper object-contain" />
                  ) : (
                    <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-md bg-canvas-deep font-body text-sm font-semibold text-ink-soft">
                      {initials(other.name)}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{other.name}</span>
                    <span className="block truncate text-xs text-ink-soft">
                      {BUSINESS_CATEGORY_LABELS[other.category]} · {other.city}
                    </span>
                    {other.promotion && (
                      <span className="mt-1.5 flex items-start gap-1 text-xs font-semibold text-brass-deep">
                        <DetailIconSvg icon="tag" className="mt-px h-3.5 w-3.5" />
                        <span className="line-clamp-2">{other.promotion}</span>
                      </span>
                    )}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

/** "RIMPP Financial Planning" → "RF", for a business with no logo. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => /^[A-Za-zÄÖÜäöü0-9]/.test(word))
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}
