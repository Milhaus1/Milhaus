// src/app/admin/events/page.tsx
// Admin's Events page. Charlie adds events himself; ones that visitors send
// in (since 2026-12-29) wait at the top until he approves them.
// Category column (2026-11-09): a picker + Save on every row, because
// events have no edit page and older events start without a category.
// It says "✓ Saved" when done (src/components/event-category-form.tsx).
// Page widened to 1200px (from 1000px) at the same time — the extra
// column pushed Delete off the edge behind a side-scroll (Terry,
// 2026-11-09). The table only scrolls sideways on screens too narrow
// for it (phones), never on a laptop or desktop. When Views and Clicks came
// (2026-12-31), organizer moved under the title and place under the date
// to keep it that way.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { approveAllEvents, approveEvent, deleteEvent, setEventCategory, toggleEventActive } from "@/app/admin/events/actions";
import { EventTrafficBox } from "@/components/event-traffic-box";
import { PostedDate } from "@/components/posted-date";
import { EventCategoryForm } from "@/components/event-category-form";
import { firstDay, lastDay } from "@/lib/event-list";
import { EVENT_CATEGORY_ADMIN_LABELS } from "@/lib/events";
import { getAllEvents } from "@/lib/events-queries";
import { EVENT_TIME_ZONE } from "@/lib/event-times";
import { allClicks, getEventTraffic } from "@/lib/event-traffic";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { trafficPeriod } from "@/lib/traffic";

const dayFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: EVENT_TIME_ZONE });

export const metadata: Metadata = {
  title: "Events",
  robots: { index: false, follow: false },
};

// German time, like every other place an event's time shows (see
// src/lib/event-times.ts).
const dateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: EVENT_TIME_ZONE,
});

const DONE = { added: "Event saved. It's on the Events page now.", approved: "Approved. It's on the Events page now." };

export default async function AdminEventsPage({ searchParams }: { searchParams: Promise<{ done?: string; traffic?: string; sort?: string }> }) {
  const { done, traffic: period, sort } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/events");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  const days = trafficPeriod(period);
  const [all, traffic] = await Promise.all([getAllEvents(), getEventTraffic(days)]);
  const waiting = all.filter((event) => event.pending);
  const views = (event: (typeof all)[number]) => traffic?.byEvent.get(event.id)?.views ?? 0;
  const byViews = sort === "views";
  const events = all.filter((event) => !event.pending);
  if (byViews) events.sort((a, b) => views(b) - views(a));
  const when = (event: (typeof all)[number]) =>
    (event.timeKnown ? dateFormatter : dayFormatter).format(new Date(event.startsAt));

  const weekly = (event: (typeof all)[number]) => `every week until ${dayFormatter.format(new Date(`${lastDay(event)}T12:00:00Z`))}`;

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[1200px] px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/admin" className="mb-2 inline-block text-sm text-ink-soft hover:text-ink">
              ← Admin
            </Link>
            <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Events</h1>
            <p className="max-w-[60ch] text-ink-soft">
              What the public Events page shows. Hide one without losing its details, or
              delete it for good.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
          <Link
            href="/admin/events/upload"
            className="whitespace-nowrap rounded-md border border-ink/40 px-5 py-2.5 text-sm font-semibold text-ink hover:border-ink"
          >
            Upload a file
          </Link>
          <Link
            href="/admin/events/new"
            className="whitespace-nowrap rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
          >
            Add an event
          </Link>
          </div>
        </div>

        {done && done in DONE && (
          <p role="status" className="mb-6 rounded-md bg-olive/10 px-3 py-3 text-olive-deep">
            {DONE[done as keyof typeof DONE]}
          </p>
        )}

        {traffic && <EventTrafficBox traffic={traffic} days={days} />}

        {/* Sent in with "Add your event", or uploaded as a file and saved
            for an OK (2026-12-29). Nothing here is online yet. */}
        {waiting.length > 0 && (
          <section className="mb-10">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-ink">Waiting for your OK ({waiting.length})</h2>
              {waiting.length > 1 && (
                <form action={approveAllEvents}>
                  {/* Only those on the screen, not one that came in since. */}
                  {waiting.map((event) => (
                    <input key={event.id} type="hidden" name="id" value={event.id} />
                  ))}
                  <button type="submit" className="min-h-11 rounded-md border border-ink/40 px-5 font-semibold text-ink hover:border-ink">
                    Approve all {waiting.length}
                  </button>
                </form>
              )}
            </div>
            <ul className="flex flex-col gap-3">
              {waiting.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-brass/40 bg-paper p-5">
                  <div className="min-w-0 max-w-[60ch]">
                    <p className="text-lg font-semibold text-ink">{event.title}</p>
                    {event.titleGerman && <p lang="de" className="text-sm text-ink-soft">{event.titleGerman}</p>}
                    <p className="text-ink-soft">
                      {[
                        event.category ? EVENT_CATEGORY_ADMIN_LABELS[event.category] : null,
                        when(event) + (event.weekly ? `, ${weekly(event)}` : event.endsAt && lastDay(event) !== firstDay(event) ? ` to ${dayFormatter.format(new Date(event.endsAt))}` : ""),
                        event.venue,
                        event.city,
                        event.base,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {event.organizerUrl && (
                      <a href={event.organizerUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-semibold text-brass underline">
                        {event.organizerUrl}
                      </a>
                    )}
                    {event.description && <p className="mt-1 text-ink">{event.description}</p>}
                    <p className="mt-1 text-sm text-ink-soft">
                      Sent in <PostedDate at={event.createdAt} inline />
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <form action={approveEvent}>
                      <input type="hidden" name="id" value={event.id} />
                      <button type="submit" className="min-h-11 rounded-md bg-brass px-5 font-semibold text-paper hover:bg-brass-deep">
                        Approve
                      </button>
                    </form>
                    <Link href={`/admin/events/${event.id}`} className="inline-flex min-h-11 items-center rounded-md border border-canvas-deep px-4 font-semibold text-ink-soft hover:border-ink hover:text-ink">
                      Edit
                    </Link>
                    <form action={deleteEvent}>
                      <input type="hidden" name="id" value={event.id} />
                      <button type="submit" className="min-h-11 rounded-md border border-canvas-deep px-4 font-semibold text-ink-soft hover:border-rust hover:text-rust">
                        Delete
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {events.length === 0 ? (
          <p className="text-ink-soft">None added yet.</p>
        ) : (
          <>
          {traffic && (
            <p className="mb-3 text-ink-soft">
              Order:{" "}
              {([[false, "By date", "/admin/events"], [true, "Most viewed first", "/admin/events?sort=views"]] as const).map(([on, label, href]) => (
                <Link key={label} href={href} scroll={false} aria-current={on === byViews ? "true" : undefined} className={`mr-4 inline-flex min-h-11 items-center ${on === byViews ? "font-semibold text-ink" : "text-brass underline"}`}>
                  {label}
                </Link>
              ))}
            </p>
          )}
          <div className="overflow-x-auto rounded-md border border-canvas-deep bg-paper">
            <table className="w-full min-w-[1000px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-canvas-deep text-left font-mono text-xs uppercase tracking-wider text-ink-soft/75">
                  <th className="px-3 py-3 font-medium">Title</th>
                  {traffic && <th className="px-3 py-3 font-medium">Views</th>}
                  {traffic && <th className="px-3 py-3 font-medium">Clicks</th>}
                  <th className="px-3 py-3 font-medium">Added</th>
                  <th className="px-3 py-3 font-medium">Category</th>
                  <th className="px-3 py-3 font-medium">When and where</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id} className="border-b border-canvas-deep last:border-0">
                    <td className="px-3 py-3 font-medium text-ink">
                      {event.title}
                      {event.titleGerman && <span lang="de" className="block text-sm font-normal text-ink-soft">{event.titleGerman}</span>}
                      {event.organizerName && <span className="block text-sm font-normal text-ink-soft">by {event.organizerName}</span>}
                    </td>
                    {traffic && <td className="px-3 py-3 text-base font-semibold tabular-nums text-ink">{views(event).toLocaleString("en-US")}</td>}
                    {traffic && <td className="px-3 py-3 text-base font-semibold tabular-nums text-ink">{allClicks(traffic.byEvent.get(event.id) ?? { website: 0, calendar: 0, directions: 0 })}</td>}
                    <td className="px-3 py-3">
                      <PostedDate at={event.createdAt} />
                    </td>
                    <td className="px-3 py-3">
                      <EventCategoryForm
                        action={setEventCategory}
                        eventId={event.id}
                        eventTitle={event.title}
                        current={event.category}
                      />
                    </td>
                    <td className="px-3 py-3 text-ink-soft">
                      {when(event)}
                      {event.weekly && <span className="block font-semibold text-ink">{weekly(event)}</span>}
                      <span className="block">
                        {event.city}
                        {event.base ? ` · ${event.base}` : ""}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-[3px] px-2 py-0.5 font-mono text-[0.66rem] font-semibold uppercase tracking-wider ${
                          event.isActive ? "bg-olive/15 text-olive-deep" : "bg-rust/15 text-rust"
                        }`}
                      >
                        {event.isActive ? "Active" : "Hidden"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        {/* Edit page added 2026-11-21 — events couldn't be changed before. */}
                        <Link
                          href={`/admin/events/${event.id}`}
                          className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                        >
                          Edit
                        </Link>
                        <form action={toggleEventActive}>
                          <input type="hidden" name="id" value={event.id} />
                          <input type="hidden" name="isActive" value={String(event.isActive)} />
                          <button
                            type="submit"
                            className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-olive hover:text-olive-deep"
                          >
                            {event.isActive ? "Hide" : "Unhide"}
                          </button>
                        </form>
                        <form action={deleteEvent}>
                          <input type="hidden" name="id" value={event.id} />
                          <button
                            type="submit"
                            className="rounded-md border border-canvas-deep px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-rust hover:text-rust"
                          >
                            Delete
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </main>
  );
}
