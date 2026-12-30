// src/app/admin/dealers/actions.ts
// Everything on Admin → Dealers (2026-12-28): setting up a dealer's
// account, their profile, the car file, their sign-in, moving cars over
// from another account, and taking their cars offline.
//
// Each action checks for an admin first and then writes with the
// service-role client: Row Level Security lets no one write `dealers`, and
// creating accounts needs it anyway. Problems come back as a message on
// the page, since production shows a thrown error without its reason.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { claimImport, runImport } from "@/lib/dealers";
import { isAdminRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { whatsappLink } from "@/lib/whatsapp";

/** What the form had when it was sent back with a problem: React empties
 * a form after its action, and nobody wants to type a dealer in twice. */
export type DealerFormState = { error: string | null; values: Record<string, string> };

/** Supabase Auth has no "sign-in off", only a ban with an end; this one is 100 years. */
const NO_SIGN_IN = "876000h";
const MAX_PICTURE_BYTES = 3 * 1024 * 1024;
const PICTURE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

async function requireAdmin(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/dealers");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");
  return user.id;
}

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

function back(id: string, kind: "error" | "done", message: string): never {
  revalidatePath("/admin/dealers", "layout");
  redirect(`/admin/dealers/${id}?${kind}=${encodeURIComponent(message)}`);
}

type ProfileFields = {
  display_name: string;
  contact_email: string;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  website_url: string | null;
  bio: string | null;
};

/** The profile fields, or what's wrong with them. */
function readProfile(formData: FormData): ProfileFields | string {
  const name = text(formData, "name");
  if (!name) return "Enter the dealer's name.";
  const email = text(formData, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter the email address that should get the enquiries.";
  const phone = text(formData, "phone");
  if (phone && phone.replace(/\D/g, "").length < 7) return "The phone number looks too short.";
  const whatsapp = text(formData, "whatsapp");
  if (whatsapp && !whatsappLink(whatsapp)) return "The WhatsApp number looks too short.";
  let website: string | null = text(formData, "website") || null;
  if (website) {
    try {
      const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(website) ? website : `https://${website}`);
      if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) throw new Error();
      website = url.toString();
    } catch {
      return "The website address isn't valid. Example: www.dealer.de";
    }
  }
  return {
    display_name: name,
    contact_email: email,
    contact_phone: phone || null,
    contact_whatsapp: whatsapp || null,
    website_url: website,
    bio: text(formData, "bio") || null,
  };
}

type Pictures = { picture: File | null; banner: File | null };

/** The logo and the banner, or what's wrong with them. The form makes them
 * small first (dealer-picture-field.tsx); this is the check that counts. */
function readPictures(formData: FormData): Pictures | string {
  const pictures: Pictures = { picture: null, banner: null };
  for (const [name, label] of [["picture", "logo"], ["banner", "banner"]] as const) {
    const file = formData.get(name);
    if (!(file instanceof File) || file.size === 0) continue;
    if (!PICTURE_TYPES[file.type]) return `The ${label} has to be a JPG, PNG or WebP file.`;
    if (file.size > MAX_PICTURE_BYTES) return `The ${label} is over 3 MB. Save it smaller and try again.`;
    pictures[name] = file;
  }
  return pictures;
}

/** Uploads what was chosen. A new file name each time, so a changed picture
 * never shows the old one. */
async function savePictures(admin: ReturnType<typeof createAdminClient>, id: string, { picture, banner }: Pictures) {
  const upload = async (kind: "photo" | "cover", file: File | null): Promise<string | null> => {
    if (!file) return null;
    const path = `${id}/${kind}-${Date.now()}.${PICTURE_TYPES[file.type]}`;
    const { error } = await admin.storage.from("profile-photos").upload(path, file, { contentType: file.type });
    if (error) {
      console.error(`dealer ${kind} failed:`, error.message);
      return null;
    }
    return admin.storage.from("profile-photos").getPublicUrl(path).data.publicUrl;
  };
  const [photoUrl, coverUrl] = await Promise.all([upload("photo", picture), upload("cover", banner)]);
  const missing = [picture && !photoUrl ? "the logo" : null, banner && !coverUrl ? "the banner" : null].filter(Boolean).join(" and ");
  return {
    columns: { ...(photoUrl ? { photo_url: photoUrl } : {}), ...(coverUrl ? { cover_image_url: coverUrl } : {}) },
    /** What didn't upload, e.g. "the banner"; empty when all is well. */
    missing,
  };
}

async function findUserId(admin: ReturnType<typeof createAdminClient>, email: string): Promise<string | null> {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user) return user.id;
    if (data.users.length < 1000) return null;
  }
}

/** "Add dealer": creates the account (no email goes out, and sign-in stays
 * off until switched on), or takes on an existing one if asked to. */
export async function createDealer(_previous: DealerFormState, formData: FormData): Promise<DealerFormState> {
  const adminId = await requireAdmin();
  const values = Object.fromEntries([...formData].flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : [])));
  const stop = (error: string): DealerFormState => ({ error, values });

  const profile = readProfile(formData);
  if (typeof profile === "string") return stop(profile);
  const pictures = readPictures(formData);
  if (typeof pictures === "string") return stop(pictures);
  const permissionNote = text(formData, "permissionNote");
  if (formData.get("permission") !== "on" || !permissionNote) {
    return stop("Tick that the dealer agreed, and note where their OK is saved. Without it their ads can't go online.");
  }

  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({ email: profile.contact_email, email_confirm: true });
  let id = created?.user?.id ?? null;
  const isNew = id !== null;
  if (!id) {
    id = await findUserId(admin, profile.contact_email);
    if (!id) return stop(`The account couldn't be created: ${error?.message ?? "unknown reason"}`);
    const { data: owner } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
    if (isAdminRole(owner?.role)) return stop("That email belongs to an admin account. Use the dealer's own email address.");
    if (formData.get("useExisting") !== "on") {
      return stop("There is already a Milhaus account with this email. If it's this dealer's, tick \"Use their existing account\" below and save again.");
    }
  }

  const undo = async (reason: string) => {
    if (isNew) await admin.auth.admin.deleteUser(id);
    return stop(`The dealer couldn't be saved: ${reason}`);
  };
  if (isNew) {
    const { error: banError } = await admin.auth.admin.updateUserById(id, { ban_duration: NO_SIGN_IN });
    if (banError) return undo(banError.message);
  }
  const saved = await savePictures(admin, id, pictures);
  const { error: profileError } = await admin
    .from("profiles")
    .update({ ...profile, role: "dealer", is_individual_lister: false, ...saved.columns })
    .eq("id", id);
  if (profileError) return undo(profileError.message);
  const { error: dealerError } = await admin.from("dealers").upsert({
    id,
    can_sign_in: !isNew,
    permission_note: permissionNote,
    permission_at: new Date().toISOString(),
    permission_by: adminId,
    ...socialNote(formData),
  });
  if (dealerError) return undo(dealerError.message);

  back(id, "done", saved.missing ? `Dealer added, but ${saved.missing} didn't upload. Try again below.` : "Dealer added. Now add their cars below.");
}

/** Where the dealer's written OK for Instagram and Facebook is saved
 * (2026-12-29); empty means they haven't agreed. */
function socialNote(formData: FormData) {
  const note = text(formData, "socialNote") || null;
  return { social_note: note, social_note_at: note ? new Date().toISOString() : null };
}

export async function updateSocialNote(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  const values = socialNote(formData);
  const { error } = await createAdminClient().from("dealers").update(values).eq("id", id);
  if (error) back(id, "error", error.message);
  revalidatePath("/admin/social");
  back(id, "done", values.social_note ? "Saved. Their photos are now under Instagram photos." : "Saved. Their photos may not be used on Instagram or Facebook.");
}

/** The profile visitors see. */
export async function updateDealer(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  const profile = readProfile(formData);
  if (typeof profile === "string") back(id, "error", profile);
  const pictures = readPictures(formData);
  if (typeof pictures === "string") back(id, "error", pictures);

  const admin = createAdminClient();
  const { data: dealer } = await admin.from("dealers").select("id").eq("id", id).maybeSingle();
  if (!dealer) redirect("/admin/dealers");
  // A new banner wins over the "Remove the banner" tick.
  const removed = formData.get("removeBanner") === "on" ? { cover_image_url: null } : {};
  const saved = await savePictures(admin, id, pictures);
  const { error } = await admin.from("profiles").update({ ...profile, ...removed, ...saved.columns }).eq("id", id);
  if (error) back(id, "error", `Not saved: ${error.message}`);
  if (saved.missing) back(id, "error", `Saved, but ${saved.missing} didn't upload. Try again.`);
  back(id, "done", "Profile saved.");
}

/** Saves the file's link, the nightly switch and how the file is read
 * (feed_options: DealerTeam "In Recon" cars too, Charlie 2026-12-30);
 * "Save and import now" also starts an import, which carries on after the
 * page has answered. */
export async function saveFeed(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  const link = text(formData, "feedUrl");
  if (link && !/^https:\/\/\S+$/i.test(link)) back(id, "error", "The link has to start with https://");
  const importOn = formData.get("importOn") === "on";
  const importNow = formData.get("then") === "import";
  if (!link && (importOn || importNow)) back(id, "error", "Paste the link to the dealer's JSON file first.");

  const admin = createAdminClient();
  const feedOptions = { dealerTeamInRecon: formData.get("dealerTeamInRecon") === "on" };
  const { error } = await admin
    .from("dealers")
    .update({ feed_url: link || null, import_on: importOn, feed_options: feedOptions })
    .eq("id", id);
  if (error) back(id, "error", `Not saved: ${error.message}`);
  if (!importNow) back(id, "done", "Saved.");

  const stopAt = Date.now() + 200_000; // inside the page's 300 s limit (maxDuration in [id]/page.tsx)
  const feedUrl = await claimImport(admin, id);
  if (!feedUrl) back(id, "error", "An import is already running. Wait until it has finished.");
  after(() => runImport(createAdminClient(), id, feedUrl, stopAt));
  back(id, "done", "The import has started. This page updates by itself.");
}

/** The private link to a dealer's traffic report (2026-12-30): make one,
 * replace it (the old one stops working), or turn it off. */
export async function setReportLink(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  const on = formData.get("then") !== "off";
  const { error } = await createAdminClient().from("dealers").update({ report_token: on ? crypto.randomUUID() : null }).eq("id", id);
  if (error) back(id, "error", `Not changed: ${error.message}`);
  back(id, "done", on ? "The report link is ready. Copy it or send it below." : "The report link is off. It no longer opens.");
}

export async function setSignIn(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  const allow = formData.get("allow") === "yes";
  const admin = createAdminClient();
  const { data: dealer } = await admin.from("dealers").select("id").eq("id", id).maybeSingle();
  if (!dealer) redirect("/admin/dealers");
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: allow ? "none" : NO_SIGN_IN });
  if (error) back(id, "error", `Not changed: ${error.message}`);
  await admin.from("dealers").update({ can_sign_in: allow }).eq("id", id);
  back(id, "done", allow ? "The dealer can sign in now." : "The dealer can't sign in any more.");
}

/** Moves every car another account loaded from a file to this dealer, with
 * its photos, dates and traffic: only the owner changes, so links to the
 * ads keep working and the next import recognises each stock number. */
export async function moveCars(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  const from = text(formData, "from");
  if (!from || from === id) back(id, "error", "Choose the account the cars are in now.");
  if (formData.get("sure") !== "on") back(id, "error", "Tick that all of these cars belong to this dealer.");

  const admin = createAdminClient();
  const { data: dealer } = await admin.from("dealers").select("id").eq("id", id).maybeSingle();
  if (!dealer) redirect("/admin/dealers");
  const cars = async (owner: string) => {
    const rows: { id: string; feed_id: string }[] = [];
    for (let start = 0; ; start += 1000) {
      const { data, error } = await admin
        .from("listings")
        .select("id, feed_id")
        .eq("owner_id", owner)
        .eq("type", "car")
        .not("feed_id", "is", null)
        .neq("status", "draft")
        .order("id")
        .range(start, start + 999);
      if (error) back(id, "error", `The cars couldn't be read: ${error.message}`);
      rows.push(...(data as typeof rows));
      if (data.length < 1000) return rows;
    }
  };
  const has = new Set((await cars(id)).map((car) => car.feed_id));
  const all = await cars(from);
  const toMove = all.filter((car) => !has.has(car.feed_id));
  let moved = 0;
  for (let start = 0; start < toMove.length; start += 100) {
    const { data, error } = await admin
      .from("listings")
      .update({ owner_id: id })
      .in("id", toMove.slice(start, start + 100).map((car) => car.id))
      .eq("owner_id", from)
      .select("id");
    if (error) back(id, "error", `Stopped after ${moved} cars: ${error.message}`);
    moved += data.length;
  }
  const left = all.length - moved;
  back(id, "done", `${moved} cars moved to this dealer.${left > 0 ? ` ${left} stayed, because this dealer already has a car with the same stock number.` : ""}`);
}

/** For when a dealer leaves: nightly import off, all their live cars
 * archived. Marked like cars the import took down, so switching the import
 * back on brings back those still in the file. */
export async function takeCarsOffline(formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  if (formData.get("sure") !== "on") back(id, "error", "Tick the box first to confirm.");
  const admin = createAdminClient();
  const { data: dealer } = await admin.from("dealers").update({ import_on: false }).eq("id", id).select("id").maybeSingle();
  if (!dealer) redirect("/admin/dealers");
  const { data, error } = await admin
    .from("listings")
    .update({ status: "archived", feed_removed_at: new Date().toISOString() })
    .eq("owner_id", id)
    .eq("type", "car")
    .eq("status", "active")
    .select("id");
  if (error) back(id, "error", `Not changed: ${error.message}`);
  back(id, "done", `${data.length} cars taken offline. The nightly import is off.`);
}
