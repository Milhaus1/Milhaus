// src/app/admin/partners/actions.ts
// Admin → Finance & insurance: add, change, pause and delete the banks and
// insurers behind the buttons on a car's page (2026-12-30).

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormResult } from "@/components/keep-form";
import { webAddress } from "@/lib/event-input";
import { isQuoteService } from "@/lib/quote-partners";
import { isAdminRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { whatsappLink } from "@/lib/whatsapp";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/partners");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");
}

export async function savePartner(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const text = (name: string) => String(formData.get(name) ?? "").trim();
  const service = text("service");
  const email = text("email");
  const whatsapp = text("whatsapp");
  const privacy = text("privacyUrl");
  if (!isQuoteService(service)) return { error: "Please choose what they offer." };
  if (!text("name")) return { error: "The name is missing." };
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(email)) return { error: "That email address doesn't look right." };
  if (whatsapp && !whatsappLink(whatsapp)) return { error: "That WhatsApp number doesn't look right. Write it like +49 151 2345678." };
  const privacyUrl = privacy ? webAddress(privacy) : null;
  if (privacy && !privacyUrl) return { error: "That link to their privacy page doesn't look right." };

  const row = {
    service,
    name: text("name").slice(0, 120),
    email: email.slice(0, 200),
    whatsapp: whatsapp || null,
    note: text("note").slice(0, 200) || null,
    privacy_url: privacyUrl,
  };
  const table = createAdminClient().from("quote_partners");
  const id = text("id");
  const { error } = id ? await table.update(row).eq("id", id) : await table.insert(row);
  if (error) return { error: error.message };
  revalidatePath("/admin/partners");
  redirect("/admin/partners?done=saved");
}

export async function setPartnerActive(formData: FormData) {
  await requireAdmin();
  const { error } = await createAdminClient()
    .from("quote_partners")
    .update({ is_active: formData.get("active") === "true" })
    .eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  redirect("/admin/partners?done=saved");
}

export async function deletePartner(formData: FormData) {
  await requireAdmin();
  const { error } = await createAdminClient().from("quote_partners").delete().eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  redirect("/admin/partners?done=deleted");
}
