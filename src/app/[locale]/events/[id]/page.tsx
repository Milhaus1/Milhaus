// src/app/[locale]/events/[id]/page.tsx
// A single event's own page — cover photo, date/time, organizer link,
// description, and the picture gallery Charlie asked for. Public, no
// sign-in wall, same as every other listing/business/seller detail page.

import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Image from "next/image";
import { LightboxTrigger } from "@/components/photo-lightbox";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ContactLink, DetailColumns, DetailIconSvg, SidebarBox, SidebarRows } from "@/components/detail-layout";
import { PostSections } from "@/components/post-sections";
import { Link } from "@/i18n/navigation";
import { ShareButton } from "@/components/share-button";
import { dayCount, firstDay, lastDay } from "@/lib/event-list";
import { eventTime } from "@/lib/event-times";
import { getEvent } from "@/lib/events-queries";
import { SITE_URL } from "@/lib/site-url";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const event = await getEvent(id);
  if (!event) return { title: "Event not found", robots: { index: false, follow: false } };

  const description = event.description ?? `${event.title} — ${event.city}, hosted by ${event.organizerName}.`;
  return pageMetadata({
    locale: await getLocale(),
    path: `/events/${event.id}`,
    title: event.title,
    description,
    images: event.coverImageUrl ? [event.coverImageUrl] : undefined,
  });
}


export default async function EventDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  const t = await getTranslations("EventDetailPage");
  const tCategory = await getTranslations("EventCategories");
  const event = await getEvent(id);
  if (!event) notFound();

  // Structured data for search/AI answer engines — same reasoning as
  // every other detail page's own JSON-LD block.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description || undefined,
    url: `${SITE_URL}/events/${event.id}`,
    startDate: event.timeKnown ? event.startsAt : firstDay(event),
    endDate: event.timeKnown ? event.endsAt || undefined : lastDay(event),
    image: event.coverImageUrl || (event.photos.length > 0 ? event.photos : undefined),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: event.venue || event.city,
      address: { "@type": "PostalAddress", addressLocality: event.city, addressCountry: "DE" },
    },
    organizer: {
      "@type": "Organization",
      name: event.organizerName,
      url: event.organizerUrl || undefined,
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Milhaus", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Events", item: `${SITE_URL}/events` },
      { "@type": "ListItem", position: 3, name: event.title, item: `${SITE_URL}/events/${event.id}` },
    ],
  };

  // Cover first, then the gallery — all of them open in the full-screen
  // viewer, where a flyer's small print or QR code can be zoomed into.
  // Always German time (Charlie's report, 2026-11-25, see event-times.ts).
  const language = (await getLocale()) === "de" ? "de-DE" : "en-US";
  const longDay = (day: string) =>
    new Intl.DateTimeFormat(language, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  const dates = dayCount(event) > 1 ? `${longDay(firstDay(event))} – ${longDay(lastDay(event))}` : longDay(firstDay(event));
  // 23:59 is what's stored when only a last day was given, not a real time.
  const closing = event.endsAt && eventTime(event.endsAt) !== "23:59" ? eventTime(event.endsAt) : null;
  const time = event.timeKnown ? `${eventTime(event.startsAt)}${closing ? `–${closing}` : ""}` : null;
  const where = [event.venue, event.city].filter(Boolean).join(", ");

  const allPhotos = [...(event.coverImageUrl ? [event.coverImageUrl] : []), ...event.photos];
  const photoOffset = event.coverImageUrl ? 1 : 0;

  return (
    <main className="flex-1 pb-14">
      {/* Static JSON we built above, not user input. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      {event.coverImageUrl ? (
        // object-contain, not object-cover — a lot of event covers are
        // flyers (logo/text/QR code throughout, not a photo that tolerates
        // a crop), and most are nowhere near this banner's full-bleed
        // width, so object-cover was both cropping content off and
        // upscaling the image until it looked stretched/blurry. The
        // canvas-deep background fills in the letterboxing instead of
        // leaving it blank.
        <LightboxTrigger
          photos={allPhotos}
          index={0}
          alt={event.title}
          className="relative flex h-56 w-full items-center justify-center bg-canvas-deep sm:h-72"
        >
          <Image src={event.coverImageUrl} alt={event.title} fill sizes="100vw" className="object-contain" priority />
        </LightboxTrigger>
      ) : null}

      {/* Same layout as the other detail pages (Charlie's mockups,
          2026-12-14; events added by Terry the same day): title left,
          a box with when / where / organiser on the right (straight after
          the title on a phone), then About the event | Location | Good to
          know and the photos. */}
      <div className="mx-auto max-w-[1120px] px-5 sm:px-8">
        <Link href="/events" className="mt-7 inline-block text-ink-soft hover:text-ink">
          {t("backToEvents")}
        </Link>
        <DetailColumns
          header={
            <div>
              {/* Category chip — Charlie's ask, 2026-11-09. */}
              {event.category && (
                <span className="inline-block rounded-full bg-canvas-deep/70 px-3 py-1 text-sm font-semibold text-ink">
                  {tCategory(event.category)}
                </span>
              )}
              <h1 className={`${event.category ? "mt-2" : ""} font-display text-2xl font-semibold text-ink sm:text-3xl`}>{event.title}</h1>
              <p className="mt-2 flex items-center gap-1.5 font-semibold text-ink">
                <DetailIconSvg icon="calendar" className="h-4 w-4 text-ink-soft" />
                {dates}
                {time && <span className="font-normal text-ink-soft">{time}</span>}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-ink-soft">
                <DetailIconSvg icon="pin" className="h-4 w-4" />
                {where}
              </p>
            </div>
          }
          sidebar={
            <SidebarBox>
              <SidebarRows
                rows={[
                  [t("when"), dates],
                  [t("time"), time],
                  [t("where"), where],
                  [t("nearestBase"), event.base],
                  [t("organizedBy"), event.organizerName],
                ]}
              />
              {event.organizerUrl && (
                <div className="mt-5">
                  <ContactLink variant="primary" icon="globe" href={event.organizerUrl} external>
                    {t("organizerWebsite")}
                  </ContactLink>
                </div>
              )}
              <div className="mt-2">
                <ShareButton title={event.title} url={`${SITE_URL}/events/${event.id}`} />
              </div>
            </SidebarBox>
          }
        >
          <PostSections
            showAllLabel={t("showAll")}
            sections={[
              { icon: "star", heading: t("sectionAbout"), text: event.description },
              { icon: "pin", heading: t("sectionLocation"), text: event.locationDetails },
              { icon: "info", heading: t("sectionGoodToKnow"), text: event.goodToKnow },
            ]}
          />

          {event.photos.length > 0 && (
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {event.photos.map((url, index) => (
                <LightboxTrigger
                  key={url}
                  photos={allPhotos}
                  index={index + photoOffset}
                  alt={event.title}
                  className="relative aspect-square w-full"
                >
                  <Image src={url} alt={event.title} fill sizes="(min-width: 640px) 33vw, 50vw" className="rounded-md object-cover" />
                </LightboxTrigger>
              ))}
            </div>
          )}

        </DetailColumns>
      </div>
    </main>
  );
}
