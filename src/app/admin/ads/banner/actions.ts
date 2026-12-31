// src/app/admin/ads/banner/actions.ts
// Saves a Special Offers banner from Admin → Ads, a new one or a change.
// A spot someone bought goes live with its first banner, like in My ads.

"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormResult } from "@/components/keep-form";
import { bannerColumns } from "@/lib/ad-banner-save";
import { isAdminRole } from "@/lib/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import en from "../../../../../messages/en.json";

export async function saveBanner(_previous: FormResult, formData: FormData): Promise<FormResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("role").eq("id", user.id).single() : { data: null };
  if (!isAdminRole(profile?.role)) return { error: "You may need to sign in again." };

  const given = formData.get("id");
  const id = typeof given === "string" && given ? given : null;
  const { data: current } = id
    ? await supabase.from("ad_slots").select("banner, image_url, duration_days, ends_at").eq("id", id).eq("placement", "special_offers").maybeSingle()
    : { data: null };
  if (id && !current) return { error: "That ad no longer exists." };

  const newId = id ?? randomUUID();
  const result = await bannerColumns(createAdminClient(), newId, current, formData);
  // Admin is in English only.
  if (!result.ok) return { error: en.BannerForm[`problem_${result.problem}`] };

  const row = { ...result.row, advertiser_name: String(formData.get("advertiserName") ?? "").trim().slice(0, 200) || result.name };
  const { error } = id
    ? await supabase
        .from("ad_slots")
        .update({ ...row, ...(current!.duration_days && !current!.ends_at ? { is_active: true } : {}) })
        .eq("id", id)
    : await supabase.from("ad_slots").insert({ id: newId, placement: "special_offers", ...row });
  if (error) return { error: error.message };

  for (const path of ["/admin/ads", "/my-ads", "/", "/offers"]) revalidatePath(path);
  redirect("/admin/ads");
}
