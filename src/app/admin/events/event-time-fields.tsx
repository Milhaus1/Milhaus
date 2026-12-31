// src/app/admin/events/event-time-fields.tsx
// The "when" part of Admin → Events → Add and Edit: separate date and time
// boxes for the start and the end. Until 2026-11-25 each was one combined
// date-and-time box, and picking a day in Safari filled in the current
// time, so events showed the time Charlie posted them (Charlie's report,
// 2026-11-25; the full story is in src/lib/event-times.ts). The time boxes
// here start empty, and since 2026-12-29 may stay empty. Times are German
// time (readEventInput in src/lib/event-input.ts).

import { eventDay, eventTime } from "@/lib/event-times";

const labelClass = "mb-1 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75";
const inputClass =
  "w-full rounded-md border border-canvas-deep bg-paper px-3 py-2 text-[0.95rem] text-charcoal placeholder:text-charcoal/40 focus:border-olive focus:outline-none";

export function EventTimeFields({
  startsAt,
  endsAt,
  timeKnown = true,
  weekly = false,
}: {
  startsAt?: string | null;
  endsAt?: string | null;
  timeKnown?: boolean;
  weekly?: boolean;
}) {
  // Only fill in the end date when it's a different day from the start —
  // a one-day event's end shows as just its time.
  const endDate = endsAt && startsAt && eventDay(endsAt) !== eventDay(startsAt) ? eventDay(endsAt) : "";

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="sr-only">When</legend>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="startDate" className={labelClass}>
            Starts — date
          </label>
          <input
            id="startDate"
            name="startDate"
            type="date"
            required
            defaultValue={startsAt ? eventDay(startsAt) : ""}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="startTime" className={labelClass}>
            Starts — time (optional)
          </label>
          <input
            id="startTime"
            name="startTime"
            type="time"
            defaultValue={startsAt && timeKnown ? eventTime(startsAt) : ""}
            className={inputClass}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="endDate" className={labelClass}>
            Last day (optional)
          </label>
          <input id="endDate" name="endDate" type="date" defaultValue={endDate} className={inputClass} />
        </div>
        <div>
          <label htmlFor="endTime" className={labelClass}>
            Ends — time (optional)
          </label>
          <input
            id="endTime"
            name="endTime"
            type="time"
            // 23:59 is what's stored when only a last day was given.
            defaultValue={endsAt && timeKnown && eventTime(endsAt) !== "23:59" ? eventTime(endsAt) : ""}
            className={inputClass}
          />
        </div>
      </div>
      {/* For a pub quiz and the like (the owner's side, 2026-12-31). */}
      <label className="flex min-h-11 items-start gap-3 text-ink">
        <input type="checkbox" name="weekly" defaultChecked={weekly} className="mt-0.5 h-5 w-5 flex-none accent-ink" />
        <span>
          Repeats every week
          <span className="block text-sm text-ink-soft">
            Shows only on the weekday of the start date, every week until the last day. The times are those of one evening.
          </span>
        </span>
      </label>
      <p className="-mt-2 text-xs text-ink-soft/75">
        German time. Leave the times empty if you don&apos;t know them. For an event over several days, enter its
        last day too. Anything longer than 7 days shows under &ldquo;Running all season&rdquo; instead of in the
        daily list, with a dot on each of its days in the calendar.
      </p>
    </fieldset>
  );
}
