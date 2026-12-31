// src/app/[locale]/events/page.tsx
// "What's on": events for the community, by day. Charlie's idea
// (2026-10-14) with a new layout from the owner's side (2026-12-29); the
// list itself is src/components/events-browser.tsx. Admins add events in
// Admin → Events, and since 2026-12-29 anyone can send one in
// (/post-event), which appears once an admin has approved it.

import { TrafficTracker } from "@/components/traffic-tracker";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { Suspense } from "react";
import { EventsBrowser } from "@/components/events-browser";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
import { Link } from "@/i18n/navigation";
import { eventDay } from "@/lib/event-times";
import { getActiveEvents } from "@/lib/events-queries";
import { getMyBase } from "@/lib/my-base";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("EventsPage");
  return pageMetadata({
    locale: await getLocale(),
    path: "/events",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function EventsPage() {
  const t = await getTranslations("EventsPage");
  const [events, myBase] = await Promise.all([getActiveEvents(), getMyBase()]);

  return (
    <main className="flex-1">
      <TrafficTracker kind="events" id="events" />
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1200px] px-5 py-7 sm:px-8 lg:py-10">
        {/* Our own drawing, no photo rights involved (an evening scene since
            2026-12-30, matching the Cars page's). The page's only
            "Add your event" is here. */}
        <div className="relative mb-6 overflow-hidden rounded-3xl bg-ink text-white">
          <Image src="/events/header-evening.svg" alt="" fill priority className="object-cover object-[76%_100%] sm:object-right-bottom" />
          <div className="absolute inset-0 bg-gradient-to-b from-ink/85 via-ink/35 to-transparent sm:bg-gradient-to-r sm:from-ink/80 sm:via-ink/25" />
          <div className="relative px-6 pb-44 pt-7 sm:max-w-[60%] sm:px-10 sm:py-14 lg:max-w-[45%] lg:py-16">
            <h1 className="font-display text-[clamp(2.1rem,9vw,3.25rem)] font-bold leading-tight tracking-tight">{t("heading")}</h1>
            <p className="mt-2 max-w-[34ch] text-lg leading-snug text-white/90 sm:text-xl">{t("subhead")}</p>
            <Link href="/post-event" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-semibold text-ink transition-colors hover:bg-canvas-deep">
              + {t("add")}
            </Link>
          </div>
        </div>
        <Suspense fallback={null}>
          {/* "Today" comes from the server: German time, whatever the
              visitor's own clock says. */}
          <EventsBrowser events={events} today={eventDay(new Date())} myBase={myBase} />
        </Suspense>
      </div>
    </main>
  );
}
