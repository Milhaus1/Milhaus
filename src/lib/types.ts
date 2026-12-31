// src/lib/types.ts
// Shared domain types. Mirrors the `listings` / `profiles` tables from the
// data model in CLAUDE.md — kept in one place so the mock data used before
// Supabase is wired up, and the real Supabase queries later, share a shape.

export type ListingType = "rental" | "car" | "product" | "service";
/** Homes only: for rent, for sale (2026-11-04), or temporary living —
 * furnished short stays, priced per night (2026-11-25, see
 * 20261125120000_add_temporary_living.sql). */
export type OfferType = "rent" | "sale" | "temporary";

/** Every listing is "self_listed" — posted by the person renting or
 * selling it. "housing_office" is a retired value kept only because the
 * database column still allows it: nothing may set it or display it, and
 * the site must never suggest a military housing office listed, approved
 * or endorsed a home (owner's decision, 2026-11-04). */
export type ListingSource = "housing_office" | "self_listed";

export type ListingStatus =
  | "draft"
  | "pending_review"
  | "active"
  | "rented"
  | "archived"
  /** 30 days after going live with no renewal — see
   * 20261102150000_add_listing_expiry.sql. Renewable from My Listings. */
  | "expired";

export type ProfileRole =
  | "owner"
  | "admin"
  // Retired along with the "housing_office" listing source (see
  // ListingSource above); kept so old rows still type-check.
  | "housing_office_partner"
  | "landlord"
  | "individual_lister"
  | "dealer";

/** Suspended/banned only blocks *new* listing creation (see the "listings:
 * authenticated users create their own listings" RLS policy) — sign-in,
 * browsing, and existing listings are untouched. */
export type ProfileStatus = "active" | "suspended" | "banned";

export interface Listing {
  id: string;
  type: ListingType;
  title: string;
  /** The first section of the post: "About the home" / "About this car"
   * (Charlie's layout email, 2026-12-14). Older posts have all their text
   * here. */
  description: string;
  /** Optional second and third sections (2026-12-14): homes have
   * Location + Good to know, cars Features & equipment + Good to know. */
  locationDetails: string | null;
  featuresText: string | null;
  goodToKnow: string | null;
  /** Homes only (2026-12-14): a WhatsApp number for a "Message on
   * WhatsApp" button, and a link to the same home on the lister's own
   * website (asked for by a temporary-living customer). */
  whatsappNumber: string | null;
  externalUrl: string | null;
  /** Homes only: the street, null when the lister left it out so that only
   * the area is shown (2026-12-31), and the postal code. */
  address: string | null;
  postalCode: string | null;
  city: string;
  /** The base this listing is closest to — used for filtering. Nullable:
   * populated by the post-a-listing form, or unset on a car ad. */
  base: string | null;
  /** Car only — set when a dealer advertises the same car at more than
   * one base/region. Null (or a single-element array, never created by
   * the form) means "just `base`". */
  bases: string[] | null;
  distanceToBase: string | null;
  /** Where the home is on the map — looked up from its address by the
   * site (src/lib/geocode.ts), for the "within 30 / 50 km of a base"
   * filter (2026-11-25). Null until looked up, if the address couldn't
   * be found, and on every other listing type. */
  latitude: number | null;
  longitude: number | null;
  /** The listing's asking price — monthly rent for a home for rent,
   * price per night for temporary living, one-time asking price for a
   * home for sale or a car. Only display formatting is conditional (the
   * "/ mo" or "/ night" suffix); the column isn't. */
  priceEurMonth: number;
  /** Homes only: for rent, for sale or temporary living. Always "rent"
   * on every other type. */
  offerType: OfferType;
  /** Temporary living only — how many people it sleeps. */
  maxGuests: number | null;
  /** Temporary living only — the shortest stay accepted, in nights. */
  minNights: number | null;
  /** Rental only — null on a car listing. */
  bedrooms: number | null;
  /** Rental only — null on a car listing. */
  bathrooms: number | null;
  sizeSqm: number | null;
  availableFrom: string | null; // ISO date, rental only
  photos: string[];
  /** Fixed set of property features — keys from AMENITY_LABELS in
   * src/lib/amenities.ts (e.g. "pet_friendly", "garage"). Rental only. */
  amenities: string[];
  /** How many off-street parking spots come with the place — Americans
   * here generally can't get a street parking permit, so this matters
   * more than it would elsewhere. Rental only. */
  parkingSpaces: number | null;
  /** What's nearby — keys from NEARBY_AMENITY_LABELS in
   * src/lib/nearby-amenities.ts (e.g. "school", "grocery_store"). Distinct
   * from `amenities` (in-unit features vs. neighborhood context). Rental only. */
  nearbyAmenities: string[];
  /** Homes only — the amenity / nearby keys the lister starred to show
   * on the card, in order. Empty = the card shows the first features. */
  highlights: string[];
  /** Rental only — null on a car listing. */
  internetType: "dsl" | "cable" | "fiber" | null;
  /** Rental only — null on a car listing. */
  internetSpeedMbps: number | null;
  /** Rental only — null on a car listing. */
  heatType: "gas" | "oil" | "electric" | null;
  /** Rental only — null on a car listing. */
  stoveType: "induction" | "standard" | null;
  /** Rental only — a "New" badge: ticked by the lister, and at most 7 days
   * old (NEW_BADGE_DAYS in listings.ts). */
  isNew: boolean;
  /** Rental only — who the home is open to, Charlie's "available to"
   * badge. "everyone" shows no badge; null on listings posted before
   * the field existed. */
  availableTo: "everyone" | "military_and_expats" | "military_only" | null;
  /** Homes only — the energy certificate (Energieausweis) details § 87
   * GEG requires in every property ad (2026-11-09 legal pass, see
   * src/components/energy-certificate-fields.tsx). "exempt" = no
   * certificate needed (e.g. a listed building). Null on homes posted
   * before the fields existed. */
  energyCertificateType: "demand" | "consumption" | "exempt" | null;
  /** kWh per m² per year, from the certificate. */
  energyValueKwh: number | null;
  /** A+ … H; null when the certificate predates classes (before May 2014). */
  energyClass: string | null;
  /** Main heating energy source, from the certificate. */
  energySource: string | null;
  yearBuilt: number | null;
  /** Car only — null on a rental. */
  make: string | null;
  /** Car only — null on a rental. */
  model: string | null;
  /** Car only — null on a rental. */
  year: number | null;
  /** Car only — null on a rental. */
  mileageKm: number | null;
  /** Car only — the unit the mileage was entered in (2026-12-07), so the
   * edit form shows it as typed. Every car is shown in miles; mileageKm
   * is the stored figure. See src/lib/mileage.ts. */
  mileageUnit: "km" | "mi";
  /** Car only — null on a rental, and nullable even on a car (optional
   * field; a lot of real listings won't specify it). */
  transmission: "automatic" | "manual" | null;
  /** Car only — whether this is a US-market car vs. a German/EU-market
   * one, which matters a lot to this audience (re-registration hassle).
   * Nullable/optional, same reasoning as transmission. */
  usSpec: boolean | null;
  /** Car only — key from CAR_BODY_TYPE_LABELS in
   * src/lib/car-body-types.ts. Nullable/optional, same reasoning as
   * transmission. */
  bodyType: string | null;
  /** Car only — a "Low Mileage" badge, set by the lister themselves
   * (not computed from mileageKm). Defaults false. */
  lowMileage: boolean;
  /** Car only — the dealer fields Charlie passed on 2026-12-01 (Bavarian
   * Motor Cars' ask; see 20261202120000_add_car_dealer_pricing.sql).
   * Each package as its own entry; empty for most private sellers. */
  packages: string[];
  /** Car only — price before the dealer's discount (MSRP). The savings
   * shown are this minus priceEurMonth, never stored. */
  originalPrice: number | null;
  /** Car only — the total the buyer pays, fees included. */
  outTheDoorPrice: number | null;
  /** Product only — key from PRODUCT_CATEGORY_LABELS in
   * src/lib/product-categories.ts. */
  productCategory: string | null;
  /** Product: key from CONDITION_LABELS in src/lib/product-categories.ts.
   * Car (2026-12-01): "new" or "used", or null when not given. Both come
   * from a `condition` column on their own details table. */
  condition: string | null;
  /** Service only — key from SERVICE_CATEGORY_LABELS in
   * src/lib/service-categories.ts. */
  serviceCategory: string | null;
  /** Service only — when true, priceEurMonth is a "starting at" figure
   * rather than a fixed price (services often can't quote a hard number
   * up front). */
  priceIsEstimate: boolean;
  /** Service only — free text like "final price depends on square
   * footage" or "contact for a custom quote". */
  pricingNote: string | null;
  source: ListingSource;
  status: ListingStatus;
  /** Admin-controlled: whether this shows in the homepage hero's 3-card
   * fan. Toggled from the admin dashboard's live-listings table. */
  isFeatured: boolean;
  /** How many times this listing's detail page has been viewed —
   * incremented server-side (src/lib/listing-views.ts), never counting
   * the owner's own views. Owner-facing only (/my-listings, the detail
   * page when the viewer is the owner), never shown publicly. */
  viewCount: number;
  /** May Milhaus show it on its own Instagram and Facebook? Null: never
   * asked (2026-12-29, Terms 12.3). */
  socialOk: boolean | null;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  statusChangedAt: string;
  /** When an active listing comes down unless renewed. Null before it
   * has ever gone live (or before the expiry migration was run). */
  expiresAt: string | null;
}
