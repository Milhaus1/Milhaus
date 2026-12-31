// src/components/listing-form.tsx
// Shared by the self-listing flow (/post, /post-car, /post-product,
// /post-service) and the admin "add a listing" flow
// (/admin/listings/new) — same three-round-trip
// submit (create a draft row for its id -> upload photos into ${id}/... ->
// update with the photo URLs and the final status) for every listing type,
// just the field set and the insert payload branch on `kind`:
//
// - self-list always submits source="self_listed" and goes live as soon
//   as it's paid for — straight away if posting is free (see the
//   publishFreeListing call below); there's no manual review step.
// - admin-add goes straight to active: an admin adding it themselves
//   *is* the review. It used to offer a "Housing office" source for
//   rentals; that's gone (2026-11-04, after Charlie and Terry met the
//   on-base Housing Office — nothing may look like the Housing Office
//   listed a home), so every listing is self_listed now.
//
// Passing `existing` switches it into edit mode (/edit-listing/[id]):
// every field starts pre-filled, photos can be removed, added or made the
// main picture (photo-picker.tsx), and saving updates the rows in place — status is never touched, so
// a live listing stays live (Terry's call, 2026-11-02, matching the
// auto-publish setup). Admin-variant edits keep the rental source picker.
//
// Kept as one component with variant + kind props, not several near-
// duplicates: the FormData/event.currentTarget bug found earlier this
// session was exactly the kind of thing that's easy to fix in one copy
// and forget in another.

"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { tidyHomeAddress } from "@/lib/home-address";
import { AMENITY_KEYS } from "@/lib/amenities";
import { BASE_NAMES } from "@/lib/bases";
import { CAR_BODY_TYPE_KEYS, CAR_BODY_TYPE_LABELS } from "@/lib/car-body-types";
import { classifyFormError } from "@/lib/friendly-error";
import { inUnit, toKm } from "@/lib/mileage";
import { PhotoPicker, photosToSave, type PhotoSelection, type PickedPhoto } from "@/components/photo-picker";
import { SocialPhotoNote } from "@/components/social-photo-note";
import { CHIP_CLASS, CHIP_GAP_PX, NARROWEST_CHIP_ROW_PX } from "@/components/card-chip-row";
import { createListingPhotoUploads, deleteRemovedListingPhotos } from "@/lib/listing-edit";
import { updateListingLocation } from "@/lib/listing-location";
import { publishFreeListing } from "@/lib/listing-publish";
import { NEARBY_AMENITY_KEYS } from "@/lib/nearby-amenities";
import { CONDITION_KEYS, CONDITION_LABELS, PRODUCT_CATEGORY_KEYS, PRODUCT_CATEGORY_LABELS } from "@/lib/product-categories";
import { SERVICE_CATEGORY_KEYS, SERVICE_CATEGORY_LABELS } from "@/lib/service-categories";
import { EnergyCertificateFields } from "@/components/energy-certificate-fields";
import { createClient } from "@/lib/supabase/client";
import type { Listing, ListingSource, OfferType } from "@/lib/types";

type Status = "idle" | "submitting" | "success" | "error";
type Variant = "self-list" | "admin-add";
type Kind = "rental" | "car" | "product" | "service";

const labelClass = "mb-1 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75";
const inputClass =
  "w-full rounded-md border border-canvas-deep bg-paper px-3 py-2 text-[0.95rem] text-charcoal placeholder:text-charcoal/40 focus:border-olive focus:outline-none";
// This form can run to ~18 fields for a rental with no visual grouping at
// all — just one undifferentiated wall of inputs, worse under time
// pressure on a phone. These act as lightweight section dividers, not
// real <fieldset>s, since the fields inside each "section" are already
// just consecutive sibling divs rather than a wrapped group.
const sectionHeadingClass =
  "mt-2 border-t border-canvas-deep pt-5 font-display text-sm font-semibold text-ink first:mt-0 first:border-t-0 first:pt-0";

function fileExtension(file: File) {
  return file.name.split(".").pop() || "jpg";
}

/** "www.example.de/flat-3" or "http://…" → "https://…"; empty → null. */
function httpsLink(value: FormDataEntryValue | null): string | null {
  const typed = String(value ?? "").trim();
  if (!typed) return null;
  return /^https?:\/\//i.test(typed) ? typed.replace(/^http:\/\//i, "https://") : `https://${typed}`;
}

// The optional second and third sections (Charlie's layout email,
// 2026-12-14). A field the form doesn't show for this kind is absent from
// formData and saved as null.
function sectionsPayload(formData: FormData) {
  const text = (name: string) => String(formData.get(name) ?? "").trim() || null;
  return {
    location_details: text("locationDetails"),
    features_text: text("featuresText"),
    good_to_know: text("goodToKnow"),
  };
}

// The type-specific half of a save — one copy shared by create and edit,
// so a field added to one can't silently go missing from the other.
function detailsPayload(kind: Kind, formData: FormData) {
  if (kind === "car") {
    return {
      table: "car_details",
      values: {
        make: formData.get("make"),
        model: formData.get("model"),
        year: Number(formData.get("year")),
        // Typed in km or miles (2026-12-07); stored in km plus the unit,
        // shown back in that unit (src/lib/mileage.ts).
        mileage_km: formData.get("mileageKm")
          ? toKm(Number(formData.get("mileageKm")), formData.get("mileageUnit") === "mi" ? "mi" : "km")
          : null,
        mileage_unit: formData.get("mileageUnit") === "mi" ? "mi" : "km",
        transmission: formData.get("transmission") || null,
        us_spec: formData.get("usSpec") ? formData.get("usSpec") === "yes" : null,
        body_type: formData.get("bodyType") || null,
        low_mileage: formData.get("lowMileage") === "on",
        // Dealer fields (Charlie, 2026-12-01) — all optional. Packages
        // are typed one per line.
        condition: formData.get("carCondition") || null,
        packages: String(formData.get("packages") ?? "")
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
        original_price: formData.get("originalPrice") ? Number(formData.get("originalPrice")) : null,
        out_the_door_price: formData.get("outTheDoorPrice") ? Number(formData.get("outTheDoorPrice")) : null,
      } as Record<string, unknown>,
    };
  }
  if (kind === "product") {
    return {
      table: "product_details",
      values: {
        product_category: formData.get("productCategory"),
        condition: formData.get("condition"),
      } as Record<string, unknown>,
    };
  }
  if (kind === "service") {
    return {
      table: "service_details",
      values: {
        service_category: formData.get("serviceCategory"),
        price_is_estimate: formData.get("priceIsEstimate") === "on",
        pricing_note: formData.get("pricingNote") || null,
      } as Record<string, unknown>,
    };
  }
  return {
    table: "rental_details",
    values: {
      address: formData.get("address") || null,
      postal_code: formData.get("postalCode") || null,
      bedrooms: Number(formData.get("bedrooms")),
      bathrooms: Number(formData.get("bathrooms")),
      size_sqm: formData.get("sizeSqm") ? Number(formData.get("sizeSqm")) : null,
      available_from: (formData.get("availableFrom") as string) || null,
      amenities: formData.getAll("amenities"),
      parking_spaces: formData.get("parkingSpaces") ? Number(formData.get("parkingSpaces")) : null,
      nearby_amenities: formData.getAll("nearbyAmenities"),
      // Only stars on items that are actually ticked count.
      highlights: formData
        .getAll("highlights")
        .filter((key) => formData.getAll("amenities").includes(key) || formData.getAll("nearbyAmenities").includes(key)),
      internet_type: formData.get("internetType") || null,
      internet_speed_mbps: formData.get("internetSpeedMbps") ? Number(formData.get("internetSpeedMbps")) : null,
      heat_type: formData.get("heatType") || null,
      stove_type: formData.get("stoveType") || null,
      is_new: formData.get("isNew") === "on",
      available_to: formData.get("availableTo") || null,
      // Contact extras (Charlie's email, 2026-12-14). The database only
      // accepts an https link, so a typed "www.…" gets https:// added.
      whatsapp_number: String(formData.get("whatsappNumber") ?? "").trim() || null,
      external_url: httpsLink(formData.get("externalUrl")),
      // Temporary living only — left out entirely for other homes, so
      // saving them never depends on these columns.
      ...(formData.has("maxGuests")
        ? {
            max_guests: Number(formData.get("maxGuests")) || null,
            min_nights: formData.get("minNights") ? Number(formData.get("minNights")) : null,
          }
        : {}),
      // § 87 GEG energy certificate — see energy-certificate-fields.tsx.
      // An "exempt" home stores no figures, whatever was typed before
      // the lister switched to it.
      ...energyCertificateValues(formData),
    } as Record<string, unknown>,
  };
}

function energyCertificateValues(formData: FormData) {
  const type = (formData.get("energyCertificateType") as string) || null;
  const hasFigures = type === "demand" || type === "consumption";
  const number = (name: string) => (hasFigures && formData.get(name) ? Number(formData.get(name)) : null);
  return {
    energy_certificate_type: type,
    energy_value_kwh: number("energyValueKwh"),
    energy_class: hasFigures ? (formData.get("energyClass") as string) || null : null,
    energy_source: hasFigures ? (formData.get("energySource") as string) || null : null,
    year_built: number("yearBuilt"),
  };
}

export function ListingForm({
  variant,
  kind = "rental",
  offerType = "rent",
  priceEur = null,
  existing,
  template,
}: {
  variant: Variant;
  kind?: Kind;
  /** Homes only — a home for rent or for sale (/post vs /post?for=sale).
   * Ignored when editing: an existing listing keeps its own. */
  offerType?: OfferType;
  /** Set on /edit-listing/[id] — pre-fills every field and saves as an
   * update instead of a new listing. */
  existing?: Listing;
  /** "List another like this one" (2026-11-25): a listing whose details
   * fill in a NEW listing's form — for a company with many similar flats
   * (Terry: "many many many TLAs around all of the bases"). Unlike
   * `existing`, nothing is edited and no photos are copied: each place
   * needs its own pictures. */
  template?: Listing;
  /** Set when this category currently costs something to post (see
   * getPostingPrice) — instead of submitting straight to
   * pending_review, the listing is saved as a draft and added to the
   * poster's cart instead. */
  priceEur?: number | null;
}) {
  const t = useTranslations("ListingForm");
  const tErrors = useTranslations("Errors");
  const tAmenities = useTranslations("Amenities");
  const tNearbyAmenities = useTranslations("NearbyAmenities");
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  // True when the save went through but "Available to" had to be left
  // out (the PGRST204 fallback below) — said out loud on the success
  // screen rather than silently dropping what the lister picked.
  const [availableToSkipped, setAvailableToSkipped] = useState(false);
  // Why the last star was refused, if it was: already 3, or the card's
  // one line is full.
  const [highlightRefusal, setHighlightRefusal] = useState<HighlightRefusal>(null);
  // Cars only — a dealer isn't tied to one base the way a rental is, so
  // this can be several (or "every location") instead of the single
  // <select> every other kind uses.
  // What the fields start with: the listing being edited, else the one
  // being copied, else nothing.
  const prefill = existing ?? template;
  const [carBases, setCarBases] = useState<string[]>(
    prefill?.bases ?? (prefill?.base ? [prefill.base] : []),
  );
  // The listing's current photos (edit mode) and the ones just chosen,
  // with the main picture marked — see src/components/photo-picker.tsx.
  const [photoSelection, setPhotoSelection] = useState<PhotoSelection>({
    photos: (existing?.photos ?? []).map((src) => ({ src })),
    mainSrc: null,
  });
  const isEdit = !!existing;

  const isAdminAdd = variant === "admin-add";
  const isRental = kind === "rental";
  const isForSale = isRental && (existing?.offerType ?? offerType) === "sale";
  // Temporary living (2026-11-25, see 20261125120000_add_temporary_living.sql):
  // a rental priced per night, with guests and a minimum stay.
  const isTemporary = isRental && (existing?.offerType ?? offerType) === "temporary";
  const isCar = kind === "car";
  const isProduct = kind === "product";
  const isService = kind === "service";

  // Put the listing on the map for the "within 30 / 50 km of a base"
  // filters (2026-11-25, see src/lib/geocode.ts). Not awaited — the
  // lookup runs on the server after answering, and the daily cron job
  // catches up anything this misses.
  function locateHome(listingId: string) {
    void updateListingLocation(listingId).catch(() => undefined);
  }

  /** The answer to the social media note, with the time as proof. An admin
   * posting or editing for someone isn't asked, so nothing changes. */
  function socialAnswer(formData: FormData): { social_ok?: boolean; social_ok_at?: string } {
    if (isAdminAdd) return {};
    return { social_ok: !formData.has("noSocialMedia"), social_ok_at: new Date().toISOString() };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // React nulls out event.currentTarget once the synchronous dispatch of
    // this event finishes — capture it now, before the first `await`, or
    // `new FormData(event.currentTarget)` below throws after resuming.
    const formData = new FormData(event.currentTarget);
    if (isRental) {
      // "71229 Leonberg" as the city and the like.
      const given = (name: string) => String(formData.get(name) ?? "");
      const home = tidyHomeAddress({ street: given("address"), postalCode: given("postalCode"), city: given("city") });
      formData.set("address", home.street ?? "");
      formData.set("postalCode", home.postalCode ?? "");
      formData.set("city", home.city);
    }
    setStatus("submitting");
    setErrorMessage("");

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setStatus("error");
      setErrorMessage(t("sessionExpired"));
      return;
    }

    // Main picture first: that's the order they're uploaded and saved in.
    const chosenPhotos = photosToSave(photoSelection);
    const files = chosenPhotos.flatMap((photo) => (photo.file ? [photo.file] : []));
    if (existing) {
      await saveEdit(existing, formData, chosenPhotos, files);
      return;
    }
    const source: ListingSource = "self_listed";

    setProgress(t("progressSaving"));
    const basePayload = {
      type: kind,
      title: formData.get("title"),
      description: formData.get("description") || "",
      ...sectionsPayload(formData),
      city: formData.get("city"),
      base: isCar ? (carBases[0] ?? null) : formData.get("base") || null,
      bases: isCar && carBases.length > 1 ? carBases : null,
      distance_to_base: formData.get("distanceToBase") || null,
      price_eur_month: Number(formData.get("priceEurMonth")),
      offer_type: isForSale ? "sale" : isTemporary ? "temporary" : "rent",
      source,
      status: "draft",
      owner_id: user.id,
      ...socialAnswer(formData),
    };

    const { data: created, error: insertError } = await supabase
      .from("listings")
      .insert(basePayload)
      .select("id")
      .single();

    if (insertError || !created) {
      setStatus("error");
      setErrorMessage(insertError ? tErrors(classifyFormError(insertError.message)) : t("saveFailed"));
      return;
    }
    const listingId = created.id as string;

    // Type-specific fields live on their own details table now (one row
    // per listing, listing_id as the PK/FK) rather than on `listings`
    // itself — see supabase/migrations/20260926180000_split_listing_types_and_trust_safety.sql.
    const details = detailsPayload(kind, formData);
    let { error: detailsError } = await supabase
      .from(details.table)
      .insert({ listing_id: listingId, ...details.values });
    // PGRST204 = PostgREST doesn't know the available_to column yet,
    // i.e. 20261102120000_add_rental_available_to.sql hasn't been run on
    // this database. Save the home without it rather than failing the
    // whole post over one optional badge.
    if (detailsError?.code === "PGRST204" && isRental) {
      setAvailableToSkipped(formData.get("availableTo") !== "everyone");
      ({ error: detailsError } = await supabase
        .from(details.table)
        .insert({ listing_id: listingId, ...details.values, available_to: undefined }));
    }
    if (detailsError) {
      setStatus("error");
      setErrorMessage(tErrors(classifyFormError(detailsError.message)));
      return;
    }

    // Signed upload slots from the server (ownership checked there), not a
    // direct browser upload: the live listing-photos storage policy was
    // found refusing owners' own uploads on 2026-11-04, so posting with
    // photos failed for everyone. Same path the edit flow already uses.
    const photoUrls: string[] = [];
    try {
      const uploads = files.length > 0 ? await createListingPhotoUploads(listingId, files.map(fileExtension)) : [];
      for (const [index, upload] of uploads.entries()) {
        setProgress(t("progressUploading", { current: index + 1, total: uploads.length }));
        const { error: uploadError } = await supabase.storage
          .from("listing-photos")
          .uploadToSignedUrl(upload.path, upload.token, files[index]);
        if (uploadError) throw uploadError;
        photoUrls.push(upload.publicUrl);
      }
    } catch (error) {
      setStatus("error");
      setErrorMessage(
        t("photoUploadFailed", { message: tErrors(classifyFormError(error instanceof Error ? error.message : String(error))) }),
      );
      return;
    }

    const needsPayment = !isAdminAdd && !!priceEur && priceEur > 0;
    setProgress(needsPayment ? t("progressCartRedirect") : t("progressPublishing"));
    const { error: updateError } = await supabase
      .from("listings")
      // A listing with a fee owing stays in draft — ListingForm's job
      // ends at "saved and added to your cart," /cart is what moves it
      // straight to active once payment actually goes through (see
      // settleCartPayment). A free self-listing lands on pending_review
      // here only for the instant it takes publishFreeListing (below) to
      // flip it — the DB's review-gate trigger blocks this component's
      // own session from setting status=active directly, so that runs
      // server-side instead.
      .update({ photos: photoUrls, status: needsPayment ? "draft" : isAdminAdd ? "active" : "pending_review" })
      .eq("id", listingId);

    if (updateError) {
      setStatus("error");
      setErrorMessage(tErrors(classifyFormError(updateError.message)));
      return;
    }

    if (needsPayment) {
      const { error: cartError } = await supabase
        .from("cart_items")
        .insert({ user_id: user.id, listing_id: listingId, price_eur: priceEur });
      if (cartError) {
        setStatus("error");
        setErrorMessage(tErrors(classifyFormError(cartError.message)));
        return;
      }
      locateHome(listingId);
      router.push("/cart");
      return;
    }

    if (!isAdminAdd) {
      // Charlie's call (2026-10-15): with postings potentially reaching
      // hundreds a day, he doesn't want to manually approve every free
      // one — he'll monitor the live site and take down anything that's
      // cheating instead. No price owed, so nothing further to wait on.
      try {
        await publishFreeListing(listingId);
      } catch (error) {
        setStatus("error");
        setErrorMessage(error instanceof Error ? tErrors(classifyFormError(error.message)) : t("saveFailed"));
        return;
      }
    }

    locateHome(listingId);
    setStatus("success");
    router.refresh();
  }

  async function saveEdit(listing: Listing, formData: FormData, chosenPhotos: PickedPhoto[], files: File[]) {
    const supabase = createClient();
    setProgress(t("progressSaving"));

    // New photos first, so a failed upload leaves the listing untouched
    // rather than half-saved.
    const newPhotoUrls: string[] = [];
    try {
      const uploads = files.length > 0 ? await createListingPhotoUploads(listing.id, files.map(fileExtension)) : [];
      for (const [index, upload] of uploads.entries()) {
        setProgress(t("progressUploading", { current: index + 1, total: uploads.length }));
        const { error: uploadError } = await supabase.storage
          .from("listing-photos")
          .uploadToSignedUrl(upload.path, upload.token, files[index]);
        if (uploadError) throw uploadError;
        newPhotoUrls.push(upload.publicUrl);
      }
    } catch (error) {
      setStatus("error");
      setErrorMessage(
        t("photoUploadFailed", {
          message: tErrors(classifyFormError(error instanceof Error ? error.message : String(error))),
        }),
      );
      return;
    }

    // The uploaded files' addresses, each in its photo's place.
    const uploaded = newPhotoUrls.values();
    const photoUrls = chosenPhotos.map((photo) => (photo.file ? uploaded.next().value! : photo.src));

    // Saving any old housing-office listing turns it into a normal one.
    const sourceUpdate = { source: "self_listed" as ListingSource };
    const { error: listingError } = await supabase
      .from("listings")
      .update({
        title: formData.get("title"),
        description: formData.get("description") || "",
        ...sectionsPayload(formData),
        city: formData.get("city"),
        base: isCar ? (carBases[0] ?? null) : formData.get("base") || null,
        bases: isCar && carBases.length > 1 ? carBases : null,
        distance_to_base: formData.get("distanceToBase") || null,
        price_eur_month: Number(formData.get("priceEurMonth")),
        photos: photoUrls,
        ...socialAnswer(formData),
        ...sourceUpdate,
      })
      .eq("id", listing.id);
    if (listingError) {
      setStatus("error");
      setErrorMessage(tErrors(classifyFormError(listingError.message)));
      return;
    }

    const details = detailsPayload(kind, formData);
    let { error: detailsError } = await supabase.from(details.table).update(details.values).eq("listing_id", listing.id);
    if (detailsError?.code === "PGRST204" && isRental) {
      setAvailableToSkipped(formData.get("availableTo") !== "everyone");
      ({ error: detailsError } = await supabase
        .from(details.table)
        .update({ ...details.values, available_to: undefined })
        .eq("listing_id", listing.id));
    }
    if (detailsError) {
      setStatus("error");
      setErrorMessage(tErrors(classifyFormError(detailsError.message)));
      return;
    }

    const removed = listing.photos.filter((url) => !photoUrls.includes(url));
    if (removed.length > 0) {
      try {
        await deleteRemovedListingPhotos(listing.id, removed);
      } catch {
        // Cleanup only — the listing itself is already saved.
      }
    }

    // The address may have changed.
    locateHome(listing.id);
    setStatus("success");
    router.refresh();
  }

  if (status === "success" && existing) {
    return (
      <div className="rounded-md border border-canvas-deep bg-paper p-6 text-center">
        <p className="mb-1 font-display text-xl font-semibold text-ink">{t("successEditTitle")}</p>
        <p className="mb-4 text-sm text-ink-soft">{t("successEditBody")}</p>
        {availableToSkipped && (
          <p className="mb-4 rounded-md border border-rust/40 bg-rust/10 px-3 py-2 text-sm text-rust">
            {t("availableToNotSaved")}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <Link
            href={`${isCar ? "/cars" : isProduct ? "/products" : isService ? "/services" : "/listings"}/${existing.id}`}
            className="text-sm font-semibold text-olive-deep hover:underline"
          >
            {t("viewListing")}
          </Link>
          {isAdminAdd ? (
            <Link href="/admin" className="text-sm font-semibold text-ink-soft hover:text-ink">
              {t("backToAdmin")}
            </Link>
          ) : (
            <Link href="/my-listings" className="text-sm font-semibold text-ink-soft hover:text-ink">
              {t("goToMyListings")}
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="rounded-md border border-canvas-deep bg-paper p-6 text-center">
        <p className="mb-1 font-display text-xl font-semibold text-ink">
          {isAdminAdd
            ? t("successAdminAddTitle")
            : isCar
              ? t("successSelfListCarTitle")
              : isProduct
                ? t("successSelfListProductTitle")
                : isService
                  ? t("successSelfListServiceTitle")
                  : t("successSelfListTitle")}
        </p>
        <p className="mb-4 text-sm text-ink-soft">
          {isAdminAdd
            ? t("successAdminAddBody")
            : isCar
              ? t("successSelfListCarBody")
              : isProduct
                ? t("successSelfListProductBody")
                : isService
                  ? t("successSelfListServiceBody")
                  : t("successSelfListBody")}
        </p>
        {availableToSkipped && (
          <p className="mb-4 rounded-md border border-rust/40 bg-rust/10 px-3 py-2 text-sm text-rust">
            {t("availableToNotSaved")}
          </p>
        )}
        {isAdminAdd ? (
          <Link href="/admin" className="text-sm font-semibold text-olive-deep hover:underline">
            {t("backToAdmin")}
          </Link>
        ) : (
          // A dealer/property manager posting several at once (or anyone
          // doing the same) had no way back to the form without manually
          // navigating away — this was a dead end otherwise, especially
          // now that a free category skips the cart entirely and lands
          // here directly instead of offering "+ Add another listing"
          // on the cart page.
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Link
              href={
                isCar
                  ? "/post-car"
                  : isProduct
                    ? "/post-product"
                    : isService
                      ? "/post-service"
                      : isForSale
                        ? "/post?for=sale"
                        : isTemporary
                          ? "/post?for=temporary"
                          : "/post"
              }
              className="text-sm font-semibold text-olive-deep hover:underline"
            >
              {isCar
                ? t("postAnotherCar")
                : isProduct
                  ? t("postAnotherProduct")
                  : isService
                    ? t("postAnotherService")
                    : t("postAnotherHome")}
            </Link>
            <Link href="/my-listings" className="text-sm font-semibold text-ink-soft hover:text-ink">
              {t("goToMyListings")}
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-5 rounded-md border border-canvas-deep bg-paper p-6 shadow-[0_8px_24px_rgba(27,42,58,0.08)]"
    >
      <p className={sectionHeadingClass}>{t("sectionBasics")}</p>

      <div>
        <label htmlFor="title" className={labelClass}>
          {t("title")}
        </label>
        <input
          id="title"
          name="title"
          required
          defaultValue={prefill?.title}
          placeholder={
            isCar
              ? t("carTitlePlaceholder")
              : isProduct
                ? t("productTitlePlaceholder")
                : isService
                  ? t("serviceTitlePlaceholder")
                  : t("titlePlaceholder")
          }
          className={inputClass}
        />
      </div>

      <div>
        {/* Homes and cars are organised into three titled sections
            (Charlie's layout email, 2026-12-14); this box is the first. */}
        <label htmlFor="description" className={labelClass}>
          {isRental ? t("aboutHome") : isCar ? t("aboutCar") : isProduct ? t("aboutItem") : t("description")}
        </label>
        <textarea
          id="description"
          name="description"
          rows={4}
          defaultValue={prefill?.description}
          placeholder={
            isCar
              ? t("carDescriptionPlaceholder")
              : isProduct
                ? t("productDescriptionPlaceholder")
                : isService
                  ? t("serviceDescriptionPlaceholder")
                  : t("descriptionPlaceholder")
          }
          className={inputClass}
        />
      </div>

      {/* Items (Buy & Sell) got the same three boxes on 2026-12-14:
          About this item | Details (one per line, like car features) |
          Good to know. */}
      {(isRental || isCar || isProduct) && (
        <>
          <div>
            <label htmlFor={isRental ? "locationDetails" : "featuresText"} className={labelClass}>
              {isRental ? t("locationDetails") : isProduct ? t("itemDetails") : t("featuresText")}
            </label>
            <textarea
              id={isRental ? "locationDetails" : "featuresText"}
              name={isRental ? "locationDetails" : "featuresText"}
              rows={isRental ? 3 : 6}
              maxLength={isRental ? 5000 : 10000}
              defaultValue={(isRental ? prefill?.locationDetails : prefill?.featuresText) ?? undefined}
              placeholder={
                isRental ? t("locationDetailsPlaceholder") : isProduct ? t("itemDetailsPlaceholder") : t("featuresTextPlaceholder")
              }
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="goodToKnow" className={labelClass}>
              {t("goodToKnow")}
            </label>
            <textarea
              id="goodToKnow"
              name="goodToKnow"
              rows={3}
              maxLength={5000}
              defaultValue={prefill?.goodToKnow ?? undefined}
              placeholder={
                isRental ? t("goodToKnowHomePlaceholder") : isProduct ? t("goodToKnowItemPlaceholder") : t("goodToKnowCarPlaceholder")
              }
              className={inputClass}
            />
          </div>
        </>
      )}

      {isCar && (
        <>
          <p className={sectionHeadingClass}>{t("sectionVehicleDetails")}</p>
          {/* Pkw-EnVKV (2026-11-09 legal pass): a dealer advertising a NEW
              car must state its fuel/energy consumption and CO₂
              emissions. Used cars — nearly everything on Milhaus — are
              exempt, so it's a hint rather than more required fields. */}
          <p className="-mt-2 text-xs text-ink-soft">{t("newCarHint")}</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="year" className={labelClass}>
              {t("year")}
            </label>
            <input
              id="year"
              name="year"
              type="number"
              min="1900"
              max="2100"
              required
              defaultValue={prefill?.year ?? undefined}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="make" className={labelClass}>
              {t("make")}
            </label>
            <input id="make" name="make" required defaultValue={prefill?.make ?? undefined} placeholder={t("makePlaceholder")} className={inputClass} />
          </div>
          <div>
            <label htmlFor="model" className={labelClass}>
              {t("model")}
            </label>
            <input id="model" name="model" required defaultValue={prefill?.model ?? undefined} placeholder={t("modelPlaceholder")} className={inputClass} />
          </div>
          <div>
            <label htmlFor="bodyType" className={labelClass}>
              {t("bodyType")}
            </label>
            <select id="bodyType" name="bodyType" className={inputClass} defaultValue={prefill?.bodyType ?? ""}>
              <option value="">{t("notSpecified")}</option>
              {CAR_BODY_TYPE_KEYS.map((key) => (
                <option key={key} value={key}>
                  {CAR_BODY_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          {/* Two columns wide: the number plus its km/mi box need the room. */}
          <div className="col-span-2">
            <label htmlFor="mileageKm" className={labelClass}>
              {t("mileageKm")}
            </label>
            <div className="flex min-w-0">
              <input
                id="mileageKm"
                name="mileageKm"
                type="number"
                min="0"
                required
                defaultValue={prefill?.mileageKm != null ? inUnit(prefill.mileageKm, prefill.mileageUnit) : undefined}
                className={`${inputClass} min-w-0 flex-1 rounded-r-none`}
              />
              {/* Mileage and its unit are required (Terry, 2026-12-07);
                  no unit is picked for the lister on a new car. */}
              <select
                name="mileageUnit"
                aria-label={t("mileageUnit")}
                required
                defaultValue={prefill?.mileageKm != null ? prefill.mileageUnit : ""}
                // Its own fixed width, not inputClass's w-full: on a phone a
                // full-width select squeezed the number and overflowed.
                className="w-[4.5rem] shrink-0 rounded-r-md border border-l-0 border-canvas-deep bg-paper px-1.5 py-2 text-[0.95rem] text-charcoal focus:border-olive focus:outline-none"
              >
                <option value="" disabled>
                  {t("mileageUnitPick")}
                </option>
                <option value="km">km</option>
                <option value="mi">mi</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="transmission" className={labelClass}>
              {t("transmission")}
            </label>
            <select id="transmission" name="transmission" className={inputClass} defaultValue={prefill?.transmission ?? ""}>
              <option value="">{t("notSpecified")}</option>
              <option value="automatic">{t("transmissionAutomatic")}</option>
              <option value="manual">{t("transmissionManual")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="usSpec" className={labelClass}>
              {t("usSpec")}
            </label>
            <select
              id="usSpec"
              name="usSpec"
              className={inputClass}
              defaultValue={prefill?.usSpec == null ? "" : prefill.usSpec ? "yes" : "no"}
            >
              <option value="">{t("notSpecified")}</option>
              <option value="yes">{t("usSpecYes")}</option>
              <option value="no">{t("usSpecNo")}</option>
            </select>
          </div>
          {/* New or used (Charlie, 2026-12-01). */}
          <div>
            <label htmlFor="carCondition" className={labelClass}>
              {t("carCondition")}
            </label>
            <select id="carCondition" name="carCondition" className={inputClass} defaultValue={prefill?.type === "car" ? (prefill.condition ?? "") : ""}>
              <option value="">{t("notSpecified")}</option>
              <option value="new">{t("carConditionNew")}</option>
              <option value="used">{t("carConditionUsed")}</option>
            </select>
          </div>
          </div>
        </>
      )}

      {isCar && (
        <label className="flex items-center gap-2 text-sm text-charcoal">
          <input type="checkbox" name="lowMileage" defaultChecked={prefill?.lowMileage} className="h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive" />
          <span>{t("lowMileageLabel")}</span>
        </label>
      )}

      {/* Packages, one per line (Charlie, 2026-12-01 — dealers list the
          factory packages, e.g. "M Sport Package"). */}
      {isCar && (
        <div>
          <label htmlFor="packages" className={labelClass}>
            {t("packages")}
          </label>
          <textarea
            id="packages"
            name="packages"
            rows={3}
            defaultValue={prefill?.packages?.join("\n") ?? ""}
            placeholder={t("packagesPlaceholder")}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-ink-soft">{t("packagesHint")}</p>
        </div>
      )}

      {isProduct && (
        <>
          <p className={sectionHeadingClass}>{t("sectionItemDetails")}</p>
          <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="productCategory" className={labelClass}>
              {t("productCategory")}
            </label>
            <select
              id="productCategory"
              name="productCategory"
              required
              className={inputClass}
              defaultValue={prefill?.productCategory ?? ""}
            >
              <option value="" disabled>
                {t("chooseOne")}
              </option>
              {PRODUCT_CATEGORY_KEYS.map((key) => (
                <option key={key} value={key}>
                  {PRODUCT_CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="condition" className={labelClass}>
              {t("condition")}
            </label>
            <select id="condition" name="condition" required className={inputClass} defaultValue={prefill?.condition ?? ""}>
              <option value="" disabled>
                {t("chooseOne")}
              </option>
              {CONDITION_KEYS.map((key) => (
                <option key={key} value={key}>
                  {CONDITION_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
          </div>
        </>
      )}

      {isService && (
        <>
          <p className={sectionHeadingClass}>{t("sectionServiceDetails")}</p>
          <div>
            <label htmlFor="serviceCategory" className={labelClass}>
              {t("serviceCategory")}
            </label>
            <select
              id="serviceCategory"
              name="serviceCategory"
              required
              className={inputClass}
              defaultValue={prefill?.serviceCategory ?? ""}
            >
              <option value="" disabled>
                {t("chooseOne")}
              </option>
              {SERVICE_CATEGORY_KEYS.map((key) => (
                <option key={key} value={key}>
                  {SERVICE_CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      <p className={sectionHeadingClass}>{t("sectionLocation")}</p>

      {isRental && (
        <>
          {/* Street last and optional (the owner's side, 2026-12-31): who
              doesn't want to show the exact house leaves it out. */}
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4">
            <div>
              <label htmlFor="postalCode" className={labelClass}>
                {t("postalCode")}
              </label>
              <input
                id="postalCode"
                name="postalCode"
                inputMode="numeric"
                autoComplete="postal-code"
                pattern="[0-9]{5}"
                title={t("postalCodeHint")}
                maxLength={5}
                // Homes from before there was a field can be saved without.
                required={!existing || Boolean(existing.postalCode)}
                defaultValue={prefill?.postalCode ?? undefined}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="city" className={labelClass}>
                {t("city")}
              </label>
              <input id="city" name="city" required defaultValue={prefill?.city} className={inputClass} />
            </div>
          </div>
          <div>
            <label htmlFor="address" className={labelClass}>
              {t("street")}
            </label>
            <input id="address" name="address" autoComplete="street-address" aria-describedby="address-hint" defaultValue={prefill?.address ?? undefined} className={inputClass} />
            <p id="address-hint" className="mt-1 text-sm text-ink-soft">
              {t("streetHint")}
            </p>
          </div>
        </>
      )}

      {!isRental && (
        <div>
          <label htmlFor="city" className={labelClass}>
            {t("city")}
          </label>
          <input id="city" name="city" required defaultValue={prefill?.city} className={inputClass} />
        </div>
      )}

      {isCar ? (
        <>
          <div>
            <label htmlFor="distanceToBase" className={labelClass}>
              {t("distanceToBase")}
            </label>
            <input
              id="distanceToBase"
              name="distanceToBase"
              defaultValue={prefill?.distanceToBase ?? undefined}
              placeholder={t("distanceToBasePlaceholder")}
              className={inputClass}
            />
          </div>

          <div>
            <span className={labelClass}>{t("carBasesLabel")}</span>
            <label className="mb-2 flex items-center gap-2 text-sm text-charcoal">
              <input
                type="checkbox"
                checked={carBases.length === BASE_NAMES.length}
                onChange={(e) => setCarBases(e.target.checked ? [...BASE_NAMES] : [])}
                className="h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive"
              />
              <span className="font-semibold">{t("allLocations")}</span>
            </label>
            <div className="flex flex-wrap gap-4">
              {BASE_NAMES.map((base) => (
                <label key={base} className="flex items-center gap-2 text-sm text-charcoal">
                  <input
                    type="checkbox"
                    checked={carBases.includes(base)}
                    onChange={(e) =>
                      setCarBases((prev) => (e.target.checked ? [...prev, base] : prev.filter((b) => b !== base)))
                    }
                    className="h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive"
                  />
                  <span>{base}</span>
                </label>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="base" className={labelClass}>
              {t("nearestBase")}
            </label>
            <select id="base" name="base" className={inputClass} defaultValue={prefill?.base ?? ""}>
              <option value="" disabled>
                {t("chooseOne")}
              </option>
              {BASE_NAMES.map((base) => (
                <option key={base} value={base}>
                  {base}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="distanceToBase" className={labelClass}>
              {t("distanceToBase")}
            </label>
            <input
              id="distanceToBase"
              name="distanceToBase"
              defaultValue={prefill?.distanceToBase ?? undefined}
              placeholder={t("distanceToBasePlaceholder")}
              className={inputClass}
            />
          </div>
        </div>
      )}

      <p className={sectionHeadingClass}>{t("sectionPriceAndDetails")}</p>

      {!isRental ? (
        <div>
          <label htmlFor="priceEurMonth" className={labelClass}>
            {isCar ? t("carPrice") : isService ? t("servicePrice") : t("productPrice")}
          </label>
          <input
            id="priceEurMonth"
            name="priceEurMonth"
            type="number"
            min="0"
            required
            defaultValue={prefill?.priceEurMonth}
            className={inputClass}
          />
          {isService && (
            <>
              <label className="mt-2 flex items-center gap-2 text-sm text-charcoal">
                <input
                  type="checkbox"
                  name="priceIsEstimate"
                  defaultChecked={prefill?.priceIsEstimate}
                  className="h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive"
                />
                <span>{t("priceIsEstimate")}</span>
              </label>
              <textarea
                name="pricingNote"
                rows={2}
                defaultValue={prefill?.pricingNote ?? undefined}
                placeholder={t("pricingNotePlaceholder")}
                className={`${inputClass} mt-2`}
              />
            </>
          )}
          {/* Dealer pricing (Charlie, 2026-12-01 — Bavarian Motor Cars'
              ask). Optional; the ad shows "Save $X" when the original
              price is higher than the asking price. */}
          {isCar && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="originalPrice" className={labelClass}>
                  {t("originalPrice")}
                </label>
                <input
                  id="originalPrice"
                  name="originalPrice"
                  type="number"
                  min="0"
                  defaultValue={prefill?.originalPrice ?? undefined}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-ink-soft">{t("originalPriceHint")}</p>
              </div>
              <div>
                <label htmlFor="outTheDoorPrice" className={labelClass}>
                  {t("outTheDoorPrice")}
                </label>
                <input
                  id="outTheDoorPrice"
                  name="outTheDoorPrice"
                  type="number"
                  min="0"
                  defaultValue={prefill?.outTheDoorPrice ?? undefined}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-ink-soft">{t("outTheDoorPriceHint")}</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="priceEurMonth" className={labelClass}>
              {isForSale ? t("salePrice") : isTemporary ? t("pricePerNight") : t("priceEurMonth")}
            </label>
            <input
              id="priceEurMonth"
              name="priceEurMonth"
              type="number"
              min="0"
              required
              defaultValue={prefill?.priceEurMonth}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="bedrooms" className={labelClass}>
              {t("bedrooms")}
            </label>
            <input
              id="bedrooms"
              name="bedrooms"
              type="number"
              min="0"
              required
              defaultValue={prefill?.bedrooms ?? undefined}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="bathrooms" className={labelClass}>
              {t("bathrooms")}
            </label>
            <input
              id="bathrooms"
              name="bathrooms"
              type="number"
              min="0"
              required
              defaultValue={prefill?.bathrooms ?? undefined}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="sizeSqm" className={labelClass}>
              {t("sizeSqm")}
            </label>
            <input
              id="sizeSqm"
              name="sizeSqm"
              type="number"
              min="0"
              defaultValue={prefill?.sizeSqm ?? undefined}
              className={inputClass}
            />
          </div>
        </div>
      )}

      {isRental && (
        <div>
          <label htmlFor="availableFrom" className={labelClass}>
            {t("availableFrom")}
          </label>
          <input
            id="availableFrom"
            name="availableFrom"
            type="date"
            defaultValue={prefill?.availableFrom?.slice(0, 10) ?? undefined}
            className={inputClass}
          />
        </div>
      )}

      {/* Temporary living: how many it sleeps (what families filter by)
          and the shortest stay accepted. */}
      {isTemporary && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="maxGuests" className={labelClass}>
              {t("maxGuests")}
            </label>
            <input
              id="maxGuests"
              name="maxGuests"
              type="number"
              min="1"
              max="30"
              required
              defaultValue={prefill?.maxGuests ?? undefined}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="minNights" className={labelClass}>
              {t("minNights")}
            </label>
            <input
              id="minNights"
              name="minNights"
              type="number"
              min="1"
              max="365"
              defaultValue={prefill?.minNights ?? undefined}
              className={inputClass}
            />
          </div>
        </div>
      )}

      {isRental && (
        <div>
          <span className={labelClass}>{t("features")}</span>
          <p className="mb-2 text-xs text-ink-soft">{t("highlightHint")}</p>
          {highlightRefusal && (
            <p role="alert" className="mb-2 rounded-md bg-brass/10 px-3 py-2 text-xs font-semibold text-brass-deep">
              {highlightRefusal === "max" ? t("highlightsMax", { max: MAX_HIGHLIGHTS }) : t("highlightsFull")}
            </p>
          )}
          {/* Fixed at 2 columns, not 3 — German compounds ("Waschmaschine/
              Trockner") run long enough that a 3rd column left too little
              width per cell and the label overflowed into its neighbor. */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* No "Pet friendly" for a home for sale — a buyer's own house. */}
            {AMENITY_KEYS.filter((key) => !(isForSale && key === "pet_friendly")).map((key) => (
              <HighlightableCheckbox
                key={key}
                name="amenities"
                value={key}
                label={tAmenities(key)}
                chipLabel={tAmenities(key)}
                defaultChecked={prefill?.amenities.includes(key)}
                defaultStarred={prefill?.highlights.includes(key)}
                starLabel={t("highlightOnCard", { item: tAmenities(key) })}
                onStarResult={setHighlightRefusal}
              />
            ))}
          </div>
        </div>
      )}

      {isRental && (
        <div>
          <label htmlFor="parkingSpaces" className={labelClass}>
            {t("parkingSpaces")}
          </label>
          <input
            id="parkingSpaces"
            name="parkingSpaces"
            type="number"
            min="0"
            defaultValue={prefill?.parkingSpaces ?? undefined}
            placeholder={t("parkingSpacesPlaceholder")}
            className={inputClass}
          />
        </div>
      )}

      {isRental && (
        <div>
          <span className={labelClass}>{t("nearbyAmenities")}</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {NEARBY_AMENITY_KEYS.map((key) => (
              <HighlightableCheckbox
                key={key}
                name="nearbyAmenities"
                value={key}
                label={tNearbyAmenities(key)}
                chipLabel={`📍 ${tNearbyAmenities(key)}`}
                defaultChecked={prefill?.nearbyAmenities.includes(key)}
                defaultStarred={prefill?.highlights.includes(key)}
                starLabel={t("highlightOnCard", { item: tNearbyAmenities(key) })}
                onStarResult={setHighlightRefusal}
              />
            ))}
          </div>
        </div>
      )}

      {isRental && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="internetType" className={labelClass}>
              {t("internetType")}
            </label>
            <select id="internetType" name="internetType" className={inputClass} defaultValue={prefill?.internetType ?? ""}>
              <option value="">{t("notSpecified")}</option>
              <option value="dsl">{t("internetTypeDsl")}</option>
              <option value="cable">{t("internetTypeCable")}</option>
              <option value="fiber">{t("internetTypeFiber")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="internetSpeedMbps" className={labelClass}>
              {t("internetSpeedMbps")}
            </label>
            <input
              id="internetSpeedMbps"
              name="internetSpeedMbps"
              type="number"
              min="0"
              defaultValue={prefill?.internetSpeedMbps ?? undefined}
              className={inputClass}
            />
          </div>
        </div>
      )}

      {isRental && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="heatType" className={labelClass}>
              {t("heatType")}
            </label>
            <select id="heatType" name="heatType" className={inputClass} defaultValue={prefill?.heatType ?? ""}>
              <option value="">{t("notSpecified")}</option>
              <option value="gas">{t("heatTypeGas")}</option>
              <option value="oil">{t("heatTypeOil")}</option>
              <option value="electric">{t("heatTypeElectric")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="stoveType" className={labelClass}>
              {t("stoveType")}
            </label>
            <select id="stoveType" name="stoveType" className={inputClass} defaultValue={prefill?.stoveType ?? ""}>
              <option value="">{t("notSpecified")}</option>
              <option value="induction">{t("stoveTypeInduction")}</option>
              <option value="standard">{t("stoveTypeStandard")}</option>
            </select>
          </div>
        </div>
      )}

      {isRental && (
        <label className="flex items-center gap-2 text-sm text-charcoal">
          <input type="checkbox" name="isNew" defaultChecked={prefill?.isNew} className="h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive" />
          <span>{t("isNewLabel")}</span>
        </label>
      )}

      {/* Charlie's "available to" ask — a three-way toggle rather than
          checkboxes so exactly one is always picked. Defaults to Everyone
          (no badge); a lister flips it only when the home is restricted.
          Not asked for a home for sale: anyone can buy a house. */}
      {isRental && !isForSale && (
        <fieldset>
          <legend className={labelClass}>{t("availableTo")}</legend>
          <div className="grid max-w-lg grid-cols-1 divide-y divide-canvas-deep overflow-hidden rounded-md border border-canvas-deep sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {(["everyone", "military_and_expats", "military_only"] as const).map((value) => (
              <label
                key={value}
                className="flex cursor-pointer items-center justify-center px-3 py-2 text-center text-sm text-charcoal transition-colors has-checked:bg-ink has-checked:text-paper has-focus-visible:ring-2 has-focus-visible:ring-olive"
              >
                <input
                  type="radio"
                  name="availableTo"
                  value={value}
                  defaultChecked={value === (prefill?.availableTo ?? "everyone")}
                  className="sr-only"
                />
                {value === "everyone"
                  ? t("availableToEveryone")
                  : value === "military_only"
                    ? t("availableToMilitaryOnly")
                    : t("availableToMilitaryAndExpats")}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {isRental && <EnergyCertificateFields existing={prefill} />}

      {/* Charlie's email, 2026-12-14: a WhatsApp button on homes, and a
          link straight to the same home on the lister's own website (a
          temporary-living customer's wish). Both optional. */}
      {isRental && (
        <>
          <p className={sectionHeadingClass}>{t("sectionContact")}</p>
          <div>
            <label htmlFor="whatsappNumber" className={labelClass}>
              {t("whatsappNumber")}
            </label>
            <input
              id="whatsappNumber"
              name="whatsappNumber"
              type="tel"
              inputMode="tel"
              pattern="\+?[0-9 \(\)\/.\-]{6,25}"
              defaultValue={prefill?.whatsappNumber ?? undefined}
              placeholder="+49 151 23456789"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-ink-soft">{t("whatsappNumberHint")}</p>
          </div>
          <div>
            <label htmlFor="externalUrl" className={labelClass}>
              {t("externalUrl")}
            </label>
            <input
              id="externalUrl"
              name="externalUrl"
              type="text"
              inputMode="url"
              maxLength={490}
              defaultValue={prefill?.externalUrl ?? undefined}
              placeholder="https://www.example.de/apartment-12"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-ink-soft">{t("externalUrlHint")}</p>
          </div>
        </>
      )}

      <p className={sectionHeadingClass}>{t("sectionPhotos")}</p>

      <PhotoPicker selection={photoSelection} onChange={setPhotoSelection} disabled={status === "submitting"} />

      {!isAdminAdd && <SocialPhotoNote defaultDeclined={existing?.socialOk === false} />}

      {!isAdminAdd && (
        // Same reasoning as post-business's owner-confirmation checkbox
        // (Terry: Charlie needs consent for everything — images, contact
        // info, logos, not just the listing itself). `required` blocks a
        // normal submit client-side; there's no equivalent server action
        // to re-check it in the way post-business/actions.ts does — this
        // form inserts directly via the browser's Supabase client, RLS-
        // protected, not a server action someone could post straight to.
        <label className="flex items-start gap-2 rounded-md border border-canvas-deep bg-canvas/40 p-3 text-sm text-charcoal">
          <input
            type="checkbox"
            name="rightsConfirmation"
            required
            className="mt-0.5 h-4 w-4 rounded border-canvas-deep text-olive focus:ring-olive"
          />
          <span>{t("rightsConfirmation")}</span>
        </label>
      )}

      {status === "error" && <p className="text-sm text-rust">{errorMessage}</p>}

      <button
        type="submit"
        disabled={status === "submitting"}
        className="rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "submitting"
          ? progress || t("submitting")
          : isEdit
            ? t("saveChanges")
            : isAdminAdd
            ? isCar
              ? t("submitAdminAddCar")
              : isProduct
                ? t("submitAdminAddProduct")
                : isService
                  ? t("submitAdminAddService")
                  : t("submitAdminAdd")
            : isCar
              ? t("submitSelfListCar")
              : isProduct
                ? t("submitSelfListProduct")
                : isService
                  ? t("submitSelfListService")
                  : t("submitSelfList")}
      </button>
    </form>
  );
}

/** At most three, matching the three spec chips on a car card (Terry,
 * 2026-11-04) — and never more than fit on one line, whichever is
 * reached first. */
const MAX_HIGHLIGHTS = 3;
type HighlightRefusal = null | "max" | "width";

/** Would every starred chip (data-chip on each checked star) sit on one
 * line of the narrowest card? Measured with the card's own chip styling,
 * so it's the real label widths in whatever language the page is in. */
function starredChipsFit(form: HTMLFormElement): boolean {
  const labels = [...form.querySelectorAll<HTMLInputElement>('input[name="highlights"]:checked')].map(
    (star) => star.dataset.chip ?? "",
  );
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;display:flex;";
  for (const label of labels) {
    const chip = document.createElement("span");
    chip.className = CHIP_CLASS;
    chip.textContent = label;
    probe.appendChild(chip);
  }
  form.appendChild(probe);
  const width =
    [...probe.children].reduce((sum, chip) => sum + (chip as HTMLElement).offsetWidth, 0) +
    Math.max(0, labels.length - 1) * CHIP_GAP_PX;
  probe.remove();
  return width <= NARROWEST_CHIP_ROW_PX;
}

/** A feature / what's-nearby checkbox with a ★ beside it for "show this
 * on the card". The star ticks the item too (you can't highlight what
 * the home doesn't have), and unticking the item clears its star; the
 * save keeps only stars on ticked items either way. A fourth star, or
 * one that would push the card's one line past full, is refused
 * (onStarResult says why, and the form shows it) — the lister can't see the card while
 * filling this in, so the form does the fitting. Uncontrolled, like
 * every other field in this form. */
function HighlightableCheckbox({
  name,
  value,
  label,
  chipLabel,
  defaultChecked,
  defaultStarred,
  starLabel,
  onStarResult,
}: {
  name: "amenities" | "nearbyAmenities";
  value: string;
  label: string;
  /** Exactly what the card's chip will say (nearby ones get a 📍). */
  chipLabel: string;
  defaultChecked?: boolean;
  defaultStarred?: boolean;
  starLabel: string;
  onStarResult: (refusal: HighlightRefusal) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-charcoal">
        <input
          type="checkbox"
          name={name}
          value={value}
          defaultChecked={defaultChecked}
          onChange={(event) => {
            if (event.currentTarget.checked) return;
            const star = event.currentTarget.form?.querySelector<HTMLInputElement>(
              `input[name="highlights"][value="${value}"]`,
            );
            if (star) star.checked = false;
            onStarResult(null);
          }}
          className="h-4 w-4 flex-shrink-0 rounded border-canvas-deep text-olive focus:ring-olive"
        />
        <span className="min-w-0">{label}</span>
      </label>
      <label title={starLabel} className="flex-shrink-0 cursor-pointer p-1">
        <input
          type="checkbox"
          name="highlights"
          value={value}
          defaultChecked={defaultStarred}
          data-chip={chipLabel}
          aria-label={starLabel}
          onChange={(event) => {
            const star = event.currentTarget;
            const form = star.form;
            if (!star.checked || !form) {
              onStarResult(null);
              return;
            }
            const starred = form.querySelectorAll('input[name="highlights"]:checked').length;
            const refusal: HighlightRefusal =
              starred > MAX_HIGHLIGHTS ? "max" : !starredChipsFit(form) ? "width" : null;
            if (refusal) {
              star.checked = false;
              onStarResult(refusal);
              return;
            }
            onStarResult(null);
            const item = form.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
            if (item) item.checked = true;
          }}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="text-lg leading-none text-charcoal/25 transition-colors hover:text-brass/60 peer-checked:text-brass peer-focus-visible:outline-2 peer-focus-visible:outline-olive"
        >
          ★
        </span>
      </label>
    </div>
  );
}
