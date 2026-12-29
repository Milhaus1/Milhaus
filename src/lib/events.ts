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

/** One color per type, on the Events page (the owner's side likes them:
 * taken out on 2026-12-29, back the same day). Dark enough for white text. */
export const EVENT_COLORS: Record<EventCategory, string> = {
  festival: "#B3202E",
  family: "#BF5510",
  culture: "#4A3A96",
  community: "#2F66AE",
  sports: "#38764A",
  food: "#8A5A9E",
  other: "#5F6580",
};

/** Our own drawing per type (public/events/), shown when an event has no
 * photo: organizers' pictures can't be used without their permission. */
export const eventPicture = (category: EventCategory | null) => `/events/${category ?? "other"}.svg`;

/** An outline icon per type, 24×24, for an event's page without a photo. */
export const EVENT_ICONS: Record<EventCategory, string> = {
  festival: "M4 10 12 4l8 6M5 10v10h14V10M4 10h16M10 20v-5h4v5",
  family: "M12 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm0 0-1 2h2l-1-2Zm0 2c0 1.5 1.5 1.5 1.5 3S12 21 12 21",
  culture: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm10-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  community: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m16 0v-1.5a3.5 3.5 0 0 0-2.5-3.35M15 4.15a3.5 3.5 0 0 1 0 6.7M13.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  sports: "m3 19 6-11 4 7 2-3 6 7H3Z",
  food: "M7 3v7a2 2 0 0 0 4 0V3M9 12v9M17 3c-2 1-3 3.5-3 6v3h3m0-9v18",
  other: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm-1 5h16M8 4v4m8-4v4",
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
