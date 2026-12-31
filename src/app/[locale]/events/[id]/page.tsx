// src/app/[locale]/events/[id]/page.tsx
// A single event's own page. Public, no sign-in wall, same as every other
// detail page. Rebuilt on 2026-12-29 (the owner's side: it looked bad):
// most events have only a title, date, place and link, and the two-column
// layout of the other detail pages left those half empty. So: a navy
// header with the date as a calendar sheet, the facts in one card, clear
// buttons, a map when the place is known (place-map.tsx), then text and
// photos if there are any, and more events.

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { notFound } from "next/navigation";
import { DetailIconSvg, type DetailIcon } from "@/components/detail-layout";
import { PlaceMap } from "@/components/place-map";
import { LightboxTrigger } from "@/components/photo-lightbox";
import { TrafficTracker } from "@/components/traffic-tracker";
import { EventIcon } from "@/components/event-icon";
import { PostSections } from "@/components/post-sections";
import { ShareButton } from "@/components/share-button";
import { Link } from "@/i18n/navigation";
import { isNearBase, DEFAULT_RADIUS_KM } from "@/lib/bases";
import { dayCount, eventHours, firstDay, lastDay, nextDay, weeklyTimes } from "@/lib/event-list";
import { eventDay, eventTime } from "@/lib/event-times";
import { getActiveEvents, getEvent } from "@/lib/events-queries";
import { jsonLdHtml, pageMetadata } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";

const MORE_EVENTS = 4;
const secondary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-ink/30 bg-white px-5 font-semibold text-ink hover:border-ink";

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

  const today = eventDay(new Date());
  // A weekly event's next date, or its last once it's over.
  const [first, last] = [firstDay(event), lastDay(event)];
  const next = nextDay(event, today) ?? last;
  const nextTimes = event.weekly ? weeklyTimes(event, next) : event;

  // Structured data for search/AI answer engines — same reasoning as
  // every other detail page's own JSON-LD block.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    alternateName: event.titleGerman || undefined,
    description: event.description || undefined,
    url: `${SITE_URL}/events/${event.id}`,
    startDate: event.timeKnown ? nextTimes.startsAt : event.weekly ? next : first,
    endDate: event.timeKnown ? nextTimes.endsAt || undefined : event.weekly ? next : last,
    eventSchedule: event.weekly
      ? {
          "@type": "Schedule",
          repeatFrequency: "P1W",
          byDay: `https://schema.org/${new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(first))}`,
          startDate: first,
          endDate: last,
          startTime: event.timeKnown ? eventTime(event.startsAt) : undefined,
          scheduleTimezone: "Europe/Berlin",
        }
      : undefined,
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

  // Always German time (Charlie's report, 2026-11-25, see event-times.ts).
  const language = (await getLocale()) === "de" ? "de-DE" : "en-US";
  const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  const longDay = (day: string) => format(day, { weekday: "long", month: "long", day: "numeric" });

  const several = dayCount(event) > 1;
  const over = last < today;
  // The calendar sheet: the day it starts, or how long it still runs.
  const running = several && first < today && !over;
  const sheet = running ? last : event.weekly ? next : first;
  const fullDay = (day: string) => format(day, { month: "long", day: "numeric", year: "numeric" });
  const dates = event.weekly ? t("everyWeekday", { weekday: format(first, { weekday: "long" }) }) : several ? `${longDay(first)} – ${longDay(last)}` : longDay(first);
  const hours = eventHours(event);
  const where = [event.venue, event.city].filter(Boolean).join(", ");
  const place = `${where}, Germany`;
  const directions = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: place })}`;

  // Cover first, then the gallery: all of them open in the full-screen
  // viewer, where a flyer's small print or QR code can be zoomed into.
  const allPhotos = [...(event.coverImageUrl ? [event.coverImageUrl] : []), ...event.photos];
  const mainPhoto = allPhotos[0];
  const otherPhotos = allPhotos.slice(1);

  // Soonest first, those near the same base before the rest.
  const others = (await getActiveEvents())
    .filter((other) => other.id !== event.id && lastDay(other) >= today)
    .sort((a, b) => nextDay(a, today)!.localeCompare(nextDay(b, today)!));
  const near = event.base ? others.filter((other) => isNearBase(other, event.base!, DEFAULT_RADIUS_KM)) : [];
  const more = (near.length > 0 ? near : others).slice(0, MORE_EVENTS);

  const facts: { icon: DetailIcon; label: string; value: React.ReactNode }[] = [
    {
      icon: "calendar",
      label: t("when"),
      value: (
        <>
          {dates}
          {hours && <span className="block font-normal text-ink-soft">{hours}</span>}
          {event.weekly && !over && (
            <span className="block font-normal text-ink-soft">
              {first > today ? `${fullDay(first)} – ${fullDay(last)}` : `${t("until")} ${fullDay(last)}`}
            </span>
          )}
        </>
      ),
    },
    {
      icon: "pin",
      label: t("where"),
      value: (
        <>
          {where}
          {event.base && <span className="block font-normal text-ink-soft">{t("kmFrom", { base: event.base })}</span>}
        </>
      ),
    },
    { icon: "user", label: t("organizedBy"), value: event.organizerName },
  ];

  return (
    <main className="flex-1 pb-16">
      {/* Static JSON we built above; jsonLdHtml makes typed text safe. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(breadcrumbJsonLd)} />
      <TrafficTracker kind="event" id={event.id} />

      <div className="mx-auto max-w-[960px] px-5 sm:px-8">
        <Link href="/events" className="my-4 inline-flex min-h-11 items-center text-ink-soft hover:text-ink">
          {t("backToEvents")}
        </Link>

        <article className="overflow-hidden rounded-3xl bg-white shadow-[0_6px_28px_rgba(16,24,66,0.10)]">
          <header className="relative overflow-hidden bg-ink text-white">
            <div className={mainPhoto ? "grid md:grid-cols-[minmax(0,1fr)_42%]" : ""}>
              <div className="relative z-10 flex flex-col gap-5 p-6 sm:flex-row sm:items-start sm:p-9">
                <div className="flex w-[4.75rem] flex-none flex-col overflow-hidden rounded-xl bg-white text-center text-ink shadow-lg">
                  <span className="bg-brass py-1 text-sm font-semibold text-white">
                    {running ? t("until") : format(sheet, { month: "short" })}
                  </span>
                  <span className="pt-1 font-display text-[2rem] font-bold leading-none">{Number(sheet.slice(8))}</span>
                  <span className="pb-1.5 pt-1 text-sm text-ink-soft">{format(sheet, running ? { month: "short" } : { weekday: "short" })}</span>
                </div>
                <div className="min-w-0">
                  {event.category && <p className="mb-1 font-medium text-white/75">{tCategory(event.category)}</p>}
                  <h1 className="font-display text-[clamp(1.55rem,6.5vw,2.35rem)] font-bold leading-[1.15] tracking-tight [overflow-wrap:anywhere] [text-wrap:balance]">
                    {event.title}
                  </h1>
                  {event.titleGerman && (
                    <p lang="de" className="mt-1.5 text-lg font-medium text-white/65 [overflow-wrap:anywhere]">
                      {event.titleGerman}
                    </p>
                  )}
                  <p className="mt-2 text-lg text-white/85">{where}</p>
                  {over && <p className="mt-3 inline-block rounded-full bg-white/15 px-4 py-1.5 font-semibold">{t("over")}</p>}
                </div>
              </div>
              {mainPhoto ? (
                // The whole picture, never cropped: many are flyers with
                // text and a QR code. A tap shows it full-screen.
                <LightboxTrigger photos={allPhotos} index={0} alt={event.title} className="relative block min-h-60 w-full bg-ink md:min-h-80">
                  <Image src={mainPhoto} alt={event.title} fill sizes="(min-width: 768px) 420px, 100vw" className="object-contain" priority />
                </LightboxTrigger>
              ) : (
                <EventIcon category={event.category} className="absolute -bottom-10 -right-6 h-64 w-64 text-white/[0.09]" />
              )}
            </div>
          </header>

          <div className="p-6 sm:p-9">
            <dl className="grid gap-6 sm:grid-cols-3">
              {facts.map(({ icon, label, value }) => (
                <div key={label} className="flex min-w-0 gap-3">
                  <DetailIconSvg icon={icon} className="mt-0.5 h-6 w-6 flex-none text-brass" />
                  <div className="min-w-0">
                    <dt className="text-[0.95rem] text-ink-soft">{label}</dt>
                    <dd className="font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>

            <div className="mt-8 flex flex-col gap-3 border-t border-canvas-deep pt-7 sm:flex-row sm:flex-wrap">
              {event.organizerUrl && (
                <a
                  href={event.organizerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-contact="website"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brass px-7 font-semibold text-white hover:bg-brass-deep"
                >
                  <DetailIconSvg icon="globe" className="h-5 w-5" />
                  {t("organizerWebsite")}
                </a>
              )}
              {!over && (
                <a href={`/api/events/${event.id}/calendar`} data-contact="calendar" className={secondary}>
                  <DetailIconSvg icon="calendar" className="h-5 w-5" />
                  {t("addToCalendar")}
                </a>
              )}
              <a href={directions} target="_blank" rel="noopener noreferrer" data-contact="directions" className={secondary}>
                <DetailIconSvg icon="pin" className="h-5 w-5" />
                {t("directions")}
              </a>
              <div className="self-center">
                <ShareButton title={event.title} url={`${SITE_URL}/events/${event.id}`} />
              </div>
            </div>
            {event.organizerUrl && !event.description && <p className="mt-5 text-ink-soft">{t("moreAt")}</p>}

            {/* Only a town would put the pin somewhere random in it. */}
            {event.venue && (
              <div className="mt-8">
                <PlaceMap
                  place={place}
                  zoom={15}
                  language={language.slice(0, 2)}
                  labels={{ title: t("mapTitle", { place: where }), show: t("showMap"), note: t("mapNote") }}
                />
              </div>
            )}

            <PostSections
              showAllLabel={t("showAll")}
              sections={[
                { icon: "star", heading: t("sectionAbout"), text: event.description },
                { icon: "pin", heading: t("sectionLocation"), text: event.locationDetails },
                { icon: "info", heading: t("sectionGoodToKnow"), text: event.goodToKnow },
              ]}
            />

            {otherPhotos.length > 0 && (
              <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {otherPhotos.map((url, index) => (
                  <LightboxTrigger key={url} photos={allPhotos} index={index + 1} alt={event.title} className="relative aspect-square w-full">
                    <Image src={url} alt={event.title} fill sizes="(min-width: 640px) 33vw, 50vw" className="rounded-xl object-cover" />
                  </LightboxTrigger>
                ))}
              </div>
            )}
          </div>
        </article>

        {more.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-4 font-display text-2xl font-bold tracking-tight text-ink">
              {near.length > 0 ? t("moreNear", { base: event.base! }) : t("moreHeading")}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {more.map((other) => {
                const day = firstDay(other) < today && !other.weekly ? null : nextDay(other, today);
                return (
                  <li key={other.id}>
                    <Link
                      href={`/events/${other.id}`}
                      className="group flex h-full items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(16,24,66,0.07)] hover:shadow-[0_6px_22px_rgba(16,24,66,0.14)]"
                    >
                      <span className="w-14 flex-none text-center leading-tight">
                        <span className="block text-sm text-brass">{day ? format(day, { month: "short" }) : t("until")}</span>
                        <span className="block font-display text-2xl font-bold text-ink">{Number((day ?? lastDay(other)).slice(8))}</span>
                        <span className="block text-sm text-ink-soft">{format(day ?? lastDay(other), day ? { weekday: "short" } : { month: "short" })}</span>
                      </span>
                      <span className="min-w-0 border-l border-canvas-deep pl-4">
                        <span className="block font-semibold leading-snug text-ink group-hover:text-brass">{other.title}</span>
                        {other.titleGerman && <span lang="de" className="block text-[0.9rem] leading-snug text-ink-soft/85">{other.titleGerman}</span>}
                        <span className="mt-0.5 block text-ink-soft">{[other.venue, other.city].filter(Boolean).join(", ")}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
