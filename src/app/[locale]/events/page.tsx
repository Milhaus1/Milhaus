// src/app/[locale]/events/page.tsx
// "What's on": events for the community, by day. Charlie's idea
// (2026-10-14) with a new layout from the owner's side (2026-12-29); the
// list itself is src/components/events-browser.tsx. Admins add events in
// Admin → Events, and since 2026-12-29 anyone can send one in
// (/post-event), which appears once an admin has approved it.

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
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
      <SponsorBannerCarousel />
      <div className="mx-auto max-w-[1200px] px-5 py-7 sm:px-8 lg:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <p className="mb-1 text-[0.85rem] font-bold uppercase tracking-wider text-brass">{t("eyebrow")}</p>
            <h1 className="font-display text-[clamp(1.8rem,8vw,2.5rem)] font-bold leading-tight tracking-tight text-ink">{t("heading")}</h1>
            <p className="mt-1.5 max-w-[56ch] text-lg text-ink-soft">{t("subhead")}</p>
          </div>
          <Link href="/post-event" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-semibold text-paper transition-colors hover:bg-ink-soft">
            + {t("add")}
          </Link>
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
