// src/lib/events.ts
// Pure types for the Events category (Charlie's ideas slide, 2026-10-14)
// — no Supabase import here, same split as businesses.ts/businesses-queries.ts:
// a "use client" grid/calendar component can import this file without
// pulling in @/lib/supabase/server transitively.

// Event categories — Charlie's ask (2026-11-09): "sports, cultural, fests
// etc". One per event, set in Admin → Events, filtered on /events under
// "Type". The keys must match the CHECK in
// supabase/migrations/20261109150000_add_event_categories.sql; the
// labels shown to visitors are EventCategories.<key> in messages/*.json.
// Terry's first draft of the list — Charlie can ask for it to change.
export const EVENT_CATEGORIES = ["sports", "culture", "festival", "family", "food", "community", "other"] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** The five types visitors choose from since 2026-12-29 (the owner's list:
 * Fests & markets, Family & kids, Music & shows, Community, Outdoors &
 * sports). "food" and "other" stay for older events and for Admin; the
 * Events page offers them only while an event uses them. */
export const EVENT_TYPES = ["festival", "family", "culture", "community", "sports"] as const satisfies readonly EventCategory[];

/** The dot in front of each type, in the list and the strip of days. */
export const EVENT_COLORS: Record<EventCategory, string> = {
  festival: "#B3202E",
  family: "#E07B39",
  culture: "#101842",
  community: "#3B6FB5",
  sports: "#3F7D4F",
  food: "#8A5A9E",
  other: "#7A7F92",
};

export function isEventCategory(value: unknown): value is EventCategory {
  return typeof value === "string" && (EVENT_CATEGORIES as readonly string[]).includes(value);
}

/** English labels for the English-only admin pages; visitors see the
 * translated ones from messages/*.json. */
export const EVENT_CATEGORY_ADMIN_LABELS: Record<EventCategory, string> = {
  sports: "Outdoors & sports",
  culture: "Music & shows (concerts, art, theatre)",
  festival: "Fests & markets (Volksfest, Christmas market…)",
  family: "Family & kids",
  food: "Food & drink",
  community: "Community & base events",
  other: "Other",
};

export interface Event {
  id: string;
  title: string;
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
