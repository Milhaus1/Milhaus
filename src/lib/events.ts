// src/lib/events.ts
// Pure types for the Events category (Charlie's ideas slide, 2026-10-14)
// — no Supabase import here, same split as businesses.ts/businesses-queries.ts:
// a "use client" grid/calendar component can import this file without
// pulling in @/lib/supabase/server transitively.

// Event categories — Charlie's ask (2026-11-09): "sports, cultural, fests
// etc". One per event, set in Admin → Events, filtered on /events under
// "Type". The keys must match the CHECK in
// supabase/migrations/20261230235000_add_party_event_type.sql; the
// labels shown to visitors are EventCategories.<key> in messages/*.json.
// Terry's first draft of the list — Charlie can ask for it to change.
export const EVENT_CATEGORIES = ["sports", "culture", "festival", "family", "food", "community", "party", "other"] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** The types visitors choose from: the owner's list of 2026-12-29 plus
 * "Parties & nightlife" (2026-12-30). "food" and "other" stay for older
 * events and for Admin; the Events page offers them only while an event
 * uses them. */
export const EVENT_TYPES = ["festival", "family", "culture", "party", "community", "sports"] as const satisfies readonly EventCategory[];

/** One color per type: the edge of its tile, its dots in the calendar and
 * the frame of its events' pictures (the owner's side, 2026-12-30: color as
 * a marker, everything else navy and cream). The pictograms are in
 * src/components/event-icon.tsx. */
export const EVENT_COLORS: Record<EventCategory, string> = {
  festival: "#A81E2D",
  family: "#C9641A",
  culture: "#54409F",
  party: "#B8860B",
  community: "#2B6CB0",
  sports: "#2C7D48",
  food: "#167C80",
  other: "#5F6580",
};

export function isEventCategory(value: unknown): value is EventCategory {
  return typeof value === "string" && (EVENT_CATEGORIES as readonly string[]).includes(value);
}

/** English labels for the English-only admin pages; visitors see the
 * translated ones from messages/*.json. */
export const EVENT_CATEGORY_ADMIN_LABELS: Record<EventCategory, string> = {
  sports: "Sports & outdoors",
  culture: "Music & shows (concerts, art, theatre)",
  festival: "Fests & markets (Volksfest, Christmas market…)",
  family: "Family & kids",
  food: "Food & drink",
  community: "Community & base events",
  party: "Parties & nightlife (club nights, karaoke…)",
  other: "Other",
};

export interface Event {
  id: string;
  title: string;
  /** Its German name ("Frühlingsfest"), shown small under the title. */
  titleGerman: string | null;
  /** "About the event" — the first of the page's sections. */
  description: string | null;
  /** Optional "Location" and "Good to know" sections (Terry, 2026-12-14,
   * same structure as homes, cars and businesses). */
  locationDetails: string | null;
  goodToKnow: string | null;
  /** Shown publicly — the whole point of "links to the organiser". */
  organizerName: string;
  organizerUrl: string | null;
  /** The short place in the list ("Haus des Waldes"), beside the town. */
  venue: string | null;
  city: string;
  base: string | null;
  /** Where it is on the map, looked up from its town (src/lib/geocode.ts)
   * for the "within 30 / 50 km of a base" filter (2026-11-25). Null until
   * looked up or if the town couldn't be found. */
  latitude: number | null;
  longitude: number | null;
  /** null for events added before categories existed (2026-11-09). */
  category: EventCategory | null;
  startsAt: string;
  /** False when no time was given: startsAt is then just midnight of the
   * first day, and no time is shown. */
  timeKnown: boolean;
  endsAt: string | null;
  /** On startsAt's weekday every week, until endsAt's day (2026-12-31).
   * endsAt's time is when each evening ends. */
  weekly: boolean;
  coverImageUrl: string | null;
  /** The gallery Charlie asked for ("Pictures") — additional photos
   * beyond the cover image, same array-of-storage-URLs shape as
   * listings.photos. */
  photos: string[];
  isActive: boolean;
  /** Sent in by a visitor and waiting in Admin → Events. */
  pending: boolean;
  createdAt: string;
  updatedAt: string;
}
