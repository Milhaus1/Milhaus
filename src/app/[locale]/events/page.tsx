// src/app/[locale]/events/page.tsx
// "What's on": events for the community, by day. Charlie's idea
// (2026-10-14) with a new layout from the owner's side (2026-12-29); the
// list itself is src/components/events-browser.tsx. Admins add events in
// Admin → Events, and since 2026-12-29 anyone can send one in
// (/post-event), which appears once an admin has approved it.

import { TrafficTracker } from "@/components/traffic-tracker";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { EventsBrowser } from "@/components/events-browser";
import { PageHero } from "@/components/page-hero";
import { SponsorBannerCarousel } from "@/components/sponsor-banner-carousel";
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
      <div className="mx-auto max-w-[1600px] px-5 pb-10 pt-3 sm:px-8 sm:pb-14 sm:pt-4">
        {/* A fair in the evening: our own drawing, no photo rights involved.
            The page's only "Add your event" is here. */}
        <PageHero image="/events/header-evening.svg" heading={t("heading")} subhead={t("subhead")} href="/post-event" button={`+ ${t("add")}`} />

        <Suspense fallback={null}>
          {/* "Today" comes from the server: German time, whatever the
              visitor's own clock says. */}
          <EventsBrowser events={events} today={eventDay(new Date())} myBase={myBase} />
        </Suspense>
      </div>
    </main>
  );
}
