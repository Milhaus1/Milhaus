// src/app/admin/businesses/actions.ts
// Create/toggle/delete for the Military-Friendly Businesses directory,
// plus the consent-management actions Terry ported from
// European-Living.live (supabase/migrations/
// 20261013180000_add_business_consent_system.sql): recording consent
// Charlie obtained himself (a signed paper form, a verbal yes), and
// resending the confirmation email for one still waiting on it.
// Authorization for the plain CRUD is enforced by the businesses RLS
// policies (admin/owner-only writes, via is_admin()), not re-checked here — same pattern as
// the other admin actions. The consent-log writes go through the admin
// client regardless, same reasoning as the public /consent/[token]
// actions: it's an audit trail, not something any authenticated role
// should freely insert into.
//
// Logo/cover are real file uploads now, not URL text fields (Charlie
// himself couldn't make sense of "paste a URL" on this same form — see
// supabase/migrations/20261021120000_add_business_logo_cover_upload_policy.sql
// and the matching change to the public /post-business form). Unlike
// that public form, this one can upload first and insert once: the
// storage policy's admin clause allows any admin/owner role to write to
// a not-yet-existing business id, so there's no insert-then-update
// round trip needed here.

"use server";

import { locateLater } from "@/lib/geocode";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { BUSINESS_CATEGORY_KEYS, BUSINESS_TAG_KEYS, type BusinessCategoryKey } from "@/lib/businesses";
import { tryActivateBusiness } from "@/lib/businesses-queries";
import { sendConsentRequestEmail } from "@/lib/consent-email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function revalidateBusinessPaths() {
  revalidatePath("/admin/businesses");
  revalidatePath("/services");
  revalidatePath("/");
}

/** Back to Admin → Businesses with a message on the page, so every button
 * says what happened. Added 2026-11-16: until then the buttons gave no
 * feedback at all, and when the database quietly refused Charlie's
 * changes (the businesses policy only allowed 'admin', not his 'owner'
 * role — see 20261116170000_businesses_admin_policy_includes_owner.sql)
 * he just saw the page reload and thought the buttons were broken. */
function backWith(kind: "notice" | "error", message: string): never {
  redirect(`/admin/businesses?${kind}=${encodeURIComponent(message)}`);
}

/** An update or delete that matched no rows means the database refused it
 * (row-level security doesn't raise an error, it just changes nothing) or
 * the business is gone. Say so instead of pretending it worked. */
const NOT_SAVED =
  "That change wasn't saved — the database refused it. Your account may not have admin rights; ask your developer to check.";

/** Admin → Businesses → Add a business: Charlie adds one himself, choosing
 * how its consent was (or will be) obtained — see the file header. */
export async function createBusiness(formData: FormData) {
  const category = formData.get("category") as string;
  if (!BUSINESS_CATEGORY_KEYS.includes(category as BusinessCategoryKey)) {
    throw new Error(`Not a real category: "${category}"`);
  }

  const email = (formData.get("email") as string | null)?.trim();
  if (!email) throw new Error("The business's own email is required.");

  const consentMethod = (formData.get("consentMethod") as string) || "email";
  const tags = BUSINESS_TAG_KEYS.filter((key) => formData.get(`tag_${key}`) === "on");
  const ratingRaw = formData.get("rating") as string;
  const reviewCountRaw = formData.get("reviewCount") as string;
  const now = new Date().toISOString();
  const businessId = crypto.randomUUID();

  const supabase = await createClient();

  // Charlie recording consent he already has (a signed form, a verbal
  // yes) rather than going through the emailed link — mark it confirmed
  // right away instead of leaving it pending with no way to resolve it.
  let consentProofUrl: string | null = null;
  const proofFile = formData.get("consentProof") as File | null;
  if (consentMethod !== "email" && proofFile && proofFile.size > 0) {
    const ext = proofFile.name.split(".").pop() || "pdf";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("consent-documents").upload(path, proofFile);
    if (uploadError) throw new Error(uploadError.message);
    const { data: urlData } = supabase.storage.from("consent-documents").getPublicUrl(path);
    consentProofUrl = urlData.publicUrl;
  }

  // Real file uploads now, not URL text fields (same ask/reasoning as
  // the public /post-business form — see that action's own header
  // comment and supabase/migrations/
  // 20261021120000_add_business_logo_cover_upload_policy.sql). An admin
  // can upload to this id's path before the row exists (that policy's
  // admin clause checks the uploader's own role, not an existing
  // businesses row), so this stays a single insert below rather than
  // the public form's insert-then-upload-then-update dance.
  async function uploadLogoOrCover(file: File | null, name: "logo" | "cover"): Promise<string | null> {
    if (!file || file.size === 0) return null;
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${businessId}/${name}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("listing-photos").upload(path, file);
    if (uploadError) throw new Error(uploadError.message);
    const { data: urlData } = supabase.storage.from("listing-photos").getPublicUrl(path);
    return urlData.publicUrl;
  }
  const logoUrl = await uploadLogoOrCover(formData.get("logo") as File | null, "logo");
  const coverUrl = await uploadLogoOrCover(formData.get("coverImage") as File | null, "cover");

  const { data: created, error } = await supabase
    .from("businesses")
    .insert({
      id: businessId,
      name: formData.get("name"),
      category,
      city: formData.get("city"),
      base: formData.get("base") || null,
      rating: ratingRaw ? Number(ratingRaw) : null,
      review_count: reviewCountRaw ? Number(reviewCountRaw) : null,
      tags,
      logo_url: logoUrl,
      cover_image_url: coverUrl,
      description: formData.get("description") || null,
      services_text: String(formData.get("servicesText") ?? "").trim() || null,
      how_to_book: String(formData.get("howToBook") ?? "").trim() || null,
      promotion: formData.get("promotion") || null,
      website_url: formData.get("websiteUrl") || null,
      phone: formData.get("phone") || null,
      instagram_url: formData.get("instagramUrl") || null,
      facebook_url: formData.get("facebookUrl") || null,
      whatsapp_number: formData.get("whatsappNumber") || null,
      email,
      consent_method: consentMethod,
      consent_requested_at: now,
      consent_note: (formData.get("consentNote") as string | null) || null,
      consent_proof_url: consentProofUrl,
      ...(consentMethod !== "email" ? { consent_status: "confirmed", consent_confirmed_at: now } : {}),
      is_featured: formData.get("isFeatured") === "on",
    })
    .select("id, name, consent_token")
    .single();

  if (error || !created) {
    throw new Error(error?.message ?? "Couldn't save that — try again.");
  }

  const admin = createAdminClient();
  await admin.from("business_consent_log").insert({
    business_id: created.id,
    business_name: created.name,
    event_type: consentMethod === "email" ? "requested" : "confirmed",
    email,
    token: created.consent_token,
    consent_method: consentMethod,
    note: (formData.get("consentNote") as string | null) || null,
  });

  if (consentMethod === "email" && created.consent_token) {
    const sent = await sendConsentRequestEmail({ to: email, businessName: created.name, token: created.consent_token });
    if (sent) await admin.from("businesses").update({ confirmation_email_sent_at: now }).eq("id", created.id);
  }

  // On the map for the Services page's distance filter (2026-11-25).
  locateLater("businesses", created.id);
  revalidateBusinessPaths();
  redirect("/admin/businesses");
}

/** A self-serve submission (status='pending_review', is_active=false)
 * becomes visible and marked active in one step — the admin approval
 * equivalent of ListingForm's admin-add going straight to active.
 * Blocked until consent is actually confirmed — the whole point of the
 * consent system is that Charlie can't publish a business he hasn't
 * verified wants to be listed, approval queue or not. */
export async function approveBusiness(formData: FormData) {
  const id = formData.get("id") as string;

  const supabase = await createClient();
  const { data: business } = await supabase.from("businesses").select("consent_status").eq("id", id).single();
  if (business?.consent_status !== "confirmed") {
    backWith("error", "Consent isn't confirmed yet — can't publish this business until it is.");
  }

  const { data: saved, error } = await supabase
    .from("businesses")
    .update({ status: "active", is_active: true })
    .eq("id", id)
    .select("id");
  if (error) backWith("error", error.message);
  if (!saved?.length) backWith("error", NOT_SAVED);

  revalidateBusinessPaths();
  backWith("notice", "Approved — the business is now live on the Services page.");
}

/** Charlie recording consent he obtained outside the email flow, for a
 * business that's already been submitted/added — e.g. a self-serve
 * submission where the owner called him instead of clicking the email
 * link. Marks it confirmed immediately so he can go on to approve it. */
export async function recordManualConsent(formData: FormData) {
  const id = formData.get("id") as string;
  const consentMethod = formData.get("consentMethod") as string;
  const note = (formData.get("consentNote") as string | null) || null;
  const now = new Date().toISOString();

  const supabase = await createClient();
  const { data: business } = await supabase.from("businesses").select("email, name").eq("id", id).single();
  if (!business) backWith("error", "Business not found.");

  let consentProofUrl: string | null = null;
  const proofFile = formData.get("consentProof") as File | null;
  if (proofFile && proofFile.size > 0) {
    const ext = proofFile.name.split(".").pop() || "pdf";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("consent-documents").upload(path, proofFile);
    if (uploadError) backWith("error", `The proof file couldn't be uploaded: ${uploadError.message}`);
    const { data: urlData } = supabase.storage.from("consent-documents").getPublicUrl(path);
    consentProofUrl = urlData.publicUrl;
  }

  const { data: saved, error } = await supabase
    .from("businesses")
    .update({
      consent_status: "confirmed",
      consent_confirmed_at: now,
      consent_method: consentMethod,
      consent_note: note,
      ...(consentProofUrl ? { consent_proof_url: consentProofUrl } : {}),
    })
    .eq("id", id)
    .select("id");
  if (error) backWith("error", error.message);
  // Only log consent once it's really saved — on 2026-11-16 the audit log
  // recorded five "confirmed" clicks for a business the database had
  // refused to change.
  if (!saved?.length) backWith("error", NOT_SAVED);

  const admin = createAdminClient();
  await admin.from("business_consent_log").insert({
    business_id: id,
    business_name: business.name,
    event_type: "confirmed",
    email: business.email ?? "",
    consent_method: consentMethod,
    note,
  });

  // Same as the emailed-link path (src/app/consent/[token]/actions.ts) —
  // if this business is only waiting on consent and already paid, this
  // is what actually publishes it.
  await tryActivateBusiness(id);

  revalidateBusinessPaths();
  backWith("notice", `Consent recorded for ${business.name}.`);
}

/** For a business still waiting on the emailed link — Charlie nudging
 * them again rather than the owner having to ask for a new one. */
export async function resendConsentEmail(formData: FormData) {
  const id = formData.get("id") as string;

  const supabase = await createClient();
  const { data: business } = await supabase
    .from("businesses")
    .select("name, email, consent_token")
    .eq("id", id)
    .single();
  if (!business?.email || !business.consent_token) {
    backWith("error", "This business has no email or consent token on file.");
  }

  const sent = await sendConsentRequestEmail({
    to: business.email,
    businessName: business.name,
    token: business.consent_token,
  });

  const admin = createAdminClient();
  if (sent) {
    await supabase.from("businesses").update({ confirmation_email_sent_at: new Date().toISOString() }).eq("id", id);
  }
  await admin.from("business_consent_log").insert({
    business_id: id,
    business_name: business.name,
    event_type: "resubmitted",
    email: business.email,
    token: business.consent_token,
    consent_method: "email",
  });

  revalidateBusinessPaths();
  // sendEmail returns false (never throws) when the site's email isn't
  // set up or Resend refuses — tell Charlie rather than look like success.
  if (!sent) {
    backWith(
      "error",
      "The email could not be sent. The site's email settings (RESEND_API_KEY and EMAIL_FROM in Vercel) may be missing or wrong. You can record consent by hand below instead.",
    );
  }
  backWith("notice", `Consent email sent to ${business.email}.`);
}

/** Admin → Businesses → "Hide" / "Unhide" in the public directory. */
export async function toggleBusinessActive(formData: FormData) {
  const id = formData.get("id") as string;
  const isActive = formData.get("isActive") === "true";

  const supabase = await createClient();
  const { data: saved, error } = await supabase
    .from("businesses")
    .update({ is_active: !isActive })
    .eq("id", id)
    .select("id");
  if (error) backWith("error", error.message);
  if (!saved?.length) backWith("error", NOT_SAVED);

  revalidateBusinessPaths();
  backWith("notice", isActive ? "Hidden from the Services page." : "Shown on the Services page again.");
}

/** Admin → Businesses → "Feature" / "Unfeature" on the homepage's Featured Businesses row. */
export async function toggleBusinessFeatured(formData: FormData) {
  const id = formData.get("id") as string;
  const isFeatured = formData.get("isFeatured") === "true";

  const supabase = await createClient();
  const { data: saved, error } = await supabase
    .from("businesses")
    .update({ is_featured: !isFeatured })
    .eq("id", id)
    .select("id");
  if (error) backWith("error", error.message);
  if (!saved?.length) backWith("error", NOT_SAVED);

  revalidateBusinessPaths();
  backWith("notice", isFeatured ? "No longer featured on the homepage." : "Featured on the homepage.");
}

/** Admin → Businesses → "Delete". The consent audit log is kept (see
 * 20261026140000_preserve_business_consent_log.sql). */
export async function deleteBusiness(formData: FormData) {
  const id = formData.get("id") as string;

  const supabase = await createClient();
  const { data: deleted, error } = await supabase.from("businesses").delete().eq("id", id).select("id");
  if (error) backWith("error", error.message);
  if (!deleted?.length) backWith("error", NOT_SAVED);

  revalidateBusinessPaths();
  backWith("notice", "Business deleted.");
}
