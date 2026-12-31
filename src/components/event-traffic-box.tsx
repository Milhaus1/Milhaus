// src/components/event-traffic-box.tsx
// "Are people using the Events page?" at the top of Admin → Events (the
// owner's side, 2026-12-31). See src/lib/event-traffic.ts.

import Link from "next/link";
import { allClicks, type EventTraffic } from "@/lib/event-traffic";
import { TRAFFIC_PERIODS, type TrafficPeriod } from "@/lib/traffic";

const number = (value: number) => value.toLocaleString("en-US");

export function EventTrafficBox({ traffic, days }: { traffic: EventTraffic; days: TrafficPeriod }) {
  const { previous, clicks } = traffic;
  const tiles = [
    { label: "Events page opened", value: traffic.pageViews, before: previous?.pageViews },
    { label: "Single events opened", value: traffic.eventViews, before: previous?.eventViews },
    {
      label: "Clicks on an event",
      value: allClicks(clicks),
      before: previous?.clicks,
      detail: `Website ${number(clicks.website)} · Calendar ${number(clicks.calendar)} · Directions ${number(clicks.directions)}`,
    },
  ];
  return (
    <section className="mb-10 rounded-2xl border border-canvas-deep bg-paper p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-ink">Are people using it?</h2>
        <div className="flex gap-2">
          {TRAFFIC_PERIODS.map((period) => (
            <Link
              key={period}
              href={`/admin/events?traffic=${period}`}
              scroll={false}
              aria-current={period === days ? "true" : undefined}
              className={`inline-flex min-h-11 items-center rounded-md border border-ink px-4 text-sm font-semibold ${period === days ? "bg-ink text-paper" : "text-ink hover:bg-canvas-deep/50"}`}
            >
              Last {period} days
            </Link>
          ))}
        </div>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {tiles.map(({ label, value, before, detail }) => (
          <div key={label} className="flex flex-col rounded-xl bg-white p-4">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums text-ink">{number(value)}</dd>
            {before !== undefined && (
              <dd className="text-sm text-ink-soft">
                {number(before)} in the {days} days before
              </dd>
            )}
            {detail && <dd className="mt-1 text-sm text-ink-soft">{detail}</dd>}
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-ink-soft">
        {traffic.firstDay
          ? `Counted since ${new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format(new Date(traffic.firstDay))}. `
          : "Nothing counted yet: it starts with the first visitor. "}
        Not counted: your own visits while signed in as an admin, search engines, and visitors who declined on the cookie
        banner. The list below shows each event&apos;s views and clicks since counting began.
      </p>
    </section>
  );
}
