// src/app/admin/social/actions.ts
// Admin → Instagram photos: noting an answer someone gave by email or on
// the phone. Row Level Security lets only admins change others' ads.

"use server";

import { revalidatePath } from "next/cache";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export async function setSocialOk(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user?.id ?? "").maybeSingle();
  if (!isAdminRole(profile?.role)) throw new Error("Only admins can change this.");
  const { data, error } = await supabase
    .from("listings")
    .update({ social_ok: formData.get("ok") === "true", social_ok_at: new Date().toISOString() })
    .eq("id", formData.get("id") as string)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("That didn't save. Try signing in again.");
  revalidatePath("/admin/social");
}
