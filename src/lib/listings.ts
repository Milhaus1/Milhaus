// src/lib/listings.ts
// Server-side reads from the real `listings` table. Row Level Security
// already scopes what each caller can see (public/anon gets status='active'
// only), so these just need the right query shape — no extra filtering here
// would be redundant, and the wrong extra filtering would hide rows RLS
// would otherwise allow (e.g. an owner or admin viewing their own listing).

import { createClient } from "@/lib/supabase/server";
import type { Listing, ListingType, OfferType } from "@/lib/types";

// Every read below selects "*, rental_details(*), car_details(*),
// product_details(*), service_details(*)" — PostgREST embeds each as a
// nested object (null when the row isn't that type, since listing_id is
// that table's PK/FK).
export const LISTING_SELECT = "*, rental_details(*), car_details(*), product_details(*), service_details(*)";

/** How long every home says "New" after it was first posted, by itself (the
 * owner's side, 2026-12-31). Before, the lister had to tick it, and until
 * 2026-12-30 it then stayed for good. Renewing or editing doesn't start it
 * again. The old tick (rental_details.is_new) isn't used any more. */
const NEW_BADGE_DAYS = 7;

// Supabase returns snake_case columns; the app's Listing type is camelCase.
// The type-specific fields now live on a joined details row rather than
// directly on `row` — mapRow flattens whichever of the three is present
// back into the same flat shape the rest of the app already expects.
export function mapRow(row: Record<string, unknown>): Listing {
  const details =
    (row.rental_details as Record<string, unknown> | null) ??
    (row.car_details as Record<string, unknown> | null) ??
    (row.product_details as Record<string, unknown> | null) ??
    (row.service_details as Record<string, unknown> | null) ??
    {};

  return {
    id: row.id as string,
    type: row.type as Listing["type"],
    title: row.title as string,
    description: row.description as string,
    locationDetails: (row.location_details as string | null) ?? null,
    featuresText: (row.features_text as string | null) ?? null,
    goodToKnow: (row.good_to_know as string | null) ?? null,
    whatsappNumber: (details.whatsapp_number as string | null) ?? null,
    externalUrl: (details.external_url as string | null) ?? null,
    address: (details.address as string | null) ?? null,
    postalCode: (details.postal_code as string | null) ?? null,
    city: row.city as string,
    base: (row.base as string | null) ?? null,
    bases: (row.bases as string[] | null) ?? null,
    distanceToBase: (row.distance_to_base as string | null) ?? null,
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
    priceEurMonth: Number(row.price_eur_month),
    // Rows from before 20261104120000_add_homes_for_sale.sql have no
    // offer_type at all; they were all rentals.
    offerType: row.offer_type === "sale" || row.offer_type === "temporary" ? row.offer_type : "rent",
    maxGuests: details.max_guests === null || details.max_guests === undefined ? null : Number(details.max_guests),
    minNights: details.min_nights === null || details.min_nights === undefined ? null : Number(details.min_nights),
    bedrooms: details.bedrooms === null || details.bedrooms === undefined ? null : Number(details.bedrooms),
    bathrooms: details.bathrooms === null || details.bathrooms === undefined ? null : Number(details.bathrooms),
    sizeSqm: details.size_sqm === null || details.size_sqm === undefined ? null : Number(details.size_sqm),
    availableFrom: (details.available_from as string | null) ?? null,
    photos: (row.photos as string[]) ?? [],
    amenities: (details.amenities as string[]) ?? [],
    parkingSpaces:
      details.parking_spaces === null || details.parking_spaces === undefined ? null : Number(details.parking_spaces),
    nearbyAmenities: (details.nearby_amenities as string[]) ?? [],
    highlights: (details.highlights as string[] | null | undefined) ?? [],
    internetType: (details.internet_type as Listing["internetType"]) ?? null,
    internetSpeedMbps:
      details.internet_speed_mbps === null || details.internet_speed_mbps === undefined
        ? null
        : Number(details.internet_speed_mbps),
    heatType: (details.heat_type as Listing["heatType"]) ?? null,
    stoveType: (details.stove_type as Listing["stoveType"]) ?? null,
    isNew: row.type === "rental" && Date.now() - Date.parse(row.created_at as string) < NEW_BADGE_DAYS * 86_400_000,
    availableTo: (details.available_to as Listing["availableTo"]) ?? null,
    energyCertificateType: (details.energy_certificate_type as Listing["energyCertificateType"]) ?? null,
    energyValueKwh:
      details.energy_value_kwh === null || details.energy_value_kwh === undefined ? null : Number(details.energy_value_kwh),
    energyClass: (details.energy_class as string | null) ?? null,
    energySource: (details.energy_source as string | null) ?? null,
    yearBuilt: details.year_built === null || details.year_built === undefined ? null : Number(details.year_built),
    make: (details.make as string | null) ?? null,
    model: (details.model as string | null) ?? null,
    year: details.year === null || details.year === undefined ? null : Number(details.year),
    mileageKm: details.mileage_km === null || details.mileage_km === undefined ? null : Number(details.mileage_km),
    mileageUnit: details.mileage_unit === "mi" ? "mi" : "km",
    transmission: (details.transmission as Listing["transmission"]) ?? null,
    usSpec: details.us_spec === null || details.us_spec === undefined ? null : Boolean(details.us_spec),
    bodyType: (details.body_type as string | null) ?? null,
    lowMileage: Boolean(details.low_mileage),
    packages: Array.isArray(details.packages) ? (details.packages as string[]) : [],
    originalPrice:
      details.original_price === null || details.original_price === undefined ? null : Number(details.original_price),
    outTheDoorPrice:
      details.out_the_door_price === null || details.out_the_door_price === undefined
        ? null
        : Number(details.out_the_door_price),
    productCategory: (details.product_category as string | null) ?? null,
    condition: (details.condition as string | null) ?? null,
    serviceCategory: (details.service_category as string | null) ?? null,
    priceIsEstimate: Boolean(details.price_is_estimate),
    pricingNote: (details.pricing_note as string | null) ?? null,
    source: row.source as Listing["source"],
    status: row.status as Listing["status"],
    isFeatured: Boolean(row.is_featured),
    viewCount: Number(row.view_count) || 0,
    socialOk: (row.social_ok as boolean | null | undefined) ?? null,
    ownerId: row.owner_id as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    statusChangedAt: row.status_changed_at as string,
    expiresAt: (row.expires_at as string | null) ?? null,
  };
}

/** Every listing visible to the current caller with status='active' — the
 * public browse page. Anonymous visitors see all of these; RLS handles the
 * restriction, this function doesn't need to know who's asking. Defaults
 * to 'rental' so the existing homepage/sitemap callers are unaffected by
 * cars existing at all — pass "car" for the cars browse page. */
export async function getActiveListings(type: ListingType = "rental"): Promise<Listing[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("status", "active")
    .eq("type", type)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getActiveListings failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}

/** The live ones among these ids, in no particular order (My favorites). */
export async function getActiveListingsByIds(ids: string[]): Promise<Listing[]> {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("listings").select(LISTING_SELECT).eq("status", "active").in("id", ids);
  if (error) {
    console.error("getActiveListingsByIds failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}

/** What the homepage's rows are dealt from: the active ads of a type,
 * starred ones (Admin) first, then newest. The page mixes them, so the
 * order only decides who's left out beyond `limit`. `offer` narrows homes
 * to for rent, for sale or temporary living. */
export async function getFeaturedListings(
  type: ListingType = "rental",
  limit = 3,
  offer?: OfferType,
): Promise<Listing[]> {
  const supabase = await createClient();
  let query = supabase.from("listings").select(LISTING_SELECT).eq("status", "active").eq("type", type);
  if (offer) query = query.eq("offer_type", offer);
  const { data, error } = await query
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    // 42703 = undefined column: the is_featured migration hasn't been run
    // on this database yet. Degrade to "most recent active" instead of
    // returning nothing — a missing migration shouldn't take down the
    // entire hero, just the featuring behavior on top of it.
    if (error.code === "42703") {
      const fallback = await getActiveListings(type);
      return fallback.filter((listing) => !offer || listing.offerType === offer).slice(0, limit);
    }
    console.error("getFeaturedListings failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}

/** A single listing by id, for the detail page. Returns null if it doesn't
 * exist *or* the current caller isn't allowed to see it (RLS) — those two
 * cases are indistinguishable from the outside, which is the point: a
 * pending listing's existence shouldn't be discoverable by guessing ids. */
export async function getListingById(id: string): Promise<Listing | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("getListingById failed:", error.message);
    return null;
  }
  return data ? mapRow(data) : null;
}

export interface SellerProfile {
  displayName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  /** Only when it isn't the phone number (dealers with a landline, 2026-12-28). */
  contactWhatsapp: string | null;
  photoUrl: string | null;
  /** Wide banner shown behind the avatar on /sellers/[id] — same
   * relationship as a business's coverImageUrl to its logoUrl. */
  coverImageUrl: string | null;
  bio: string | null;
  /** A self-lister's own small business, if they have one — the optional
   * "Company" line under the bio on /sellers/[id]. Distinct from
   * Charlie's vetted advertiser businesses directory. */
  websiteUrl: string | null;
  businessLogoUrl: string | null;
  /** Private seller or business, for the seller card (§ 312l BGB) —
   * only what's actually been declared: "private" = they ticked "I'm an
   * individual (not a business)" on their profile; "business" = Charlie
   * made them a dealer; null = neither, so no label is shown rather
   * than guessing (most families never tick the box while posting is
   * free). */
  sellerType: "private" | "business" | null;
}

/** The public seller card shown on every listing's detail page, and the
 * standalone /sellers/[id] profile page. Public on purpose — Charlie's
 * call, modeled on bookoo's own seller card, no sign-in wall — so this
 * only returns null when the id doesn't match a profile that owns at
 * least one active listing (the RLS policy's condition); a pending/
 * rented-out/archived-only seller has nothing to show here. */
export async function getSellerProfile(ownerId: string): Promise<SellerProfile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "display_name, contact_email, contact_phone, contact_whatsapp, photo_url, cover_image_url, bio, website_url, business_logo_url, is_individual_lister, role",
    )
    .eq("id", ownerId)
    .maybeSingle();

  if (error || !data) return null;
  return {
    displayName: data.display_name as string | null,
    contactEmail: data.contact_email as string | null,
    contactPhone: data.contact_phone as string | null,
    contactWhatsapp: data.contact_whatsapp as string | null,
    photoUrl: data.photo_url as string | null,
    coverImageUrl: data.cover_image_url as string | null,
    bio: data.bio as string | null,
    websiteUrl: data.website_url as string | null,
    businessLogoUrl: data.business_logo_url as string | null,
    sellerType: data.is_individual_lister ? "private" : data.role === "dealer" ? "business" : null,
  };
}

/** A seller's active listings, any type — "more from this seller" on a
 * listing detail page (pass excludeId to leave out the one on screen), or
 * the full set on the standalone /sellers/[id] page (omit it). */
export async function getSellerListings(
  ownerId: string,
  excludeId?: string,
  limit = 4,
): Promise<Listing[]> {
  const supabase = await createClient();
  let query = supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("owner_id", ownerId)
    .eq("status", "active");
  if (excludeId) query = query.neq("id", excludeId);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(limit);

  if (error) {
    console.error("getSellerListings failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}

/** "My listings" dashboard — every listing the signed-in caller owns,
 * any status, any type. RLS's "owner reads own listings" policy is what
 * actually scopes this to the caller; a signed-out or mismatched-id call
 * just comes back empty rather than needing its own check here. */
export async function getMyListings(ownerId: string): Promise<Listing[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getMyListings failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}

/** Admin dashboard: submissions waiting on review. RLS only lets an admin
 * see other people's pending_review rows, so this naturally returns
 * nothing for a non-admin caller rather than needing its own check. */
export async function getPendingListings(): Promise<Listing[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("status", "pending_review")
    .order("created_at");

  if (error) {
    console.error("getPendingListings failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}

/** Admin dashboard: everything currently live (active or rented), for the
 * "what's live" table and its one-click status changes. */
export async function getLiveListings(): Promise<Listing[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .in("status", ["active", "rented"])
    // Newest posting first, matching the "Posted" column (2026-12-30).
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getLiveListings failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}

/** Admin dashboard: everything archived — a rejected submission, or a
 * house that came off the market, or one that expired after 30 days
 * without being renewed. Once a listing hits `archived`/`expired` it drops
 * out of getLiveListings entirely, so this is the only place an admin can
 * find it again to bring it back with Relist. */
export async function getArchivedListings(): Promise<Listing[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .in("status", ["archived", "expired"])
    .order("status_changed_at", { ascending: false });

  if (error) {
    console.error("getArchivedListings failed:", error.message);
    return [];
  }
  return (data ?? []).map(mapRow);
}
