// src/components/event-icon.tsx
// The pictogram of an event type, and the picture beside an event in the
// lists: its own photo, or the pictogram in cream on navy (organizers'
// photos can't be used without their permission). Both sit in a frame in
// the type's color, so the type can be told at a glance (the owner's side,
// 2026-12-30). They replaced drawings in a different color each, which
// looked childish.

import Image from "next/image";
import { EVENT_COLORS, type Event, type EventCategory } from "@/lib/events";

/** Solid shapes on a 24 × 24 grid. */
const SHAPES: Record<EventCategory, React.ReactNode> = {
  // A market stall
  festival: (
    <>
      <path d="M4.3 3h15.4l2 6.2H2.3Z" />
      <path d="M2.3 10.3a3.23 3.2 0 0 0 6.46 0 3.23 3.2 0 0 0 6.47 0 3.23 3.2 0 0 0 6.47 0Z" />
      <path d="M4 14.6h1.7v1.9h12.6v-1.9H20V21H4Z" />
    </>
  ),
  // Balloons
  family: (
    <>
      <path d="M8.5 2a5.5 5.8 0 0 0-1 11.5L7 15h3l-.5-1.5A5.5 5.8 0 0 0 8.5 2Z" />
      <path d="M16.5 7.5a4.3 4.5 0 0 1 .8 8.9l.4 1.1h-2.4l.4-1.1a4.3 4.5 0 0 1 .8-8.9Z" />
      <path d="M8.5 15c0 3 2 3 2 6.5M16.5 17.5c0 2-1.5 2.5-1.5 4" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" />
    </>
  ),
  // Notes
  culture: <path d="M8 5.5 20.5 3v13.3a3.2 3.2 0 1 1-2-2.95V8L10 9.7v8.6a3.2 3.2 0 1 1-2-2.95Z" />,
  // A cocktail
  party: (
    <>
      <path d="M3 5h18l-7.9 9.2V19H17v2H7v-2h3.9v-4.8Z" />
      <circle cx="17.5" cy="3.8" r="2" />
    </>
  ),
  // People
  community: (
    <>
      <circle cx="8.5" cy="7" r="3.7" />
      <path d="M1.5 20v-2.5a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5V20Z" />
      <circle cx="17" cy="8" r="2.9" />
      <path d="M17 20h5.5v-2a4.5 4.5 0 0 0-4.5-4.5h-1.6a6.5 6.5 0 0 1 .6 3Z" />
    </>
  ),
  // A runner: fits a hike as well as a match
  sports: (
    <>
      <circle cx="15.8" cy="3.9" r="2.3" />
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13.3 8.9 11 14" strokeWidth={4} />
        <path d="M13.6 8.4 16.7 11.6 20 10.6M12.9 8 8.4 8.2 6.4 11.5M11.3 14.3 15 16.8 13.9 21.6M10.7 14.4 8.7 18 4 18.2" strokeWidth={2.3} />
      </g>
    </>
  ),
  // Knife and fork
  food: (
    <path d="M5.5 2.5v6M8 2.5v6M10.5 2.5v6M5.5 8.5a2.5 2.5 0 0 0 5 0M8 11v10.5M17.5 21.500V2.500c-2.6 1.5-3.5 4.5-3.5 7.500v3h3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  ),
  // A calendar sheet
  other: <path d="M7 2h2.2v2.500h5.600V2H17v2.500h2A2 2 0 0 1 21 6.500V8.500H3V6.500a2 2 0 0 1 2-2h2ZM3 10.300h18V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />,
};

export function EventIcon({ category, className }: { category: EventCategory | null; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {SHAPES[category ?? "other"]}
    </svg>
  );
}

export function EventPicture({
  event,
  className,
  iconClassName = "h-11 w-11",
}: {
  event: Pick<Event, "category"> & { coverImageUrl?: string | null };
  /** Its size, and the frame's width (border-3 or border-4). */
  className: string;
  iconClassName?: string;
}) {
  return (
    <span
      className={`relative flex flex-none items-center justify-center overflow-hidden rounded-[14px] bg-ink text-[#F3EAD3] ${className}`}
      style={{ borderColor: EVENT_COLORS[event.category ?? "other"] }}
    >
      {event.coverImageUrl ? (
        <Image src={event.coverImageUrl} alt="" fill sizes="160px" className="object-cover transition-transform duration-300 group-hover:scale-105" />
      ) : (
        <EventIcon category={event.category} className={iconClassName} />
      )}
    </span>
  );
}
