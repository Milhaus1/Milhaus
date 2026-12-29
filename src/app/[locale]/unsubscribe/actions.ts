// src/app/[locale]/unsubscribe/actions.ts
// The buttons on the unsubscribe page. The secret in the link stands in
// for signing in, and all it can do is switch emails off.

"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { isUuid, personOf, switchAllOff } from "@/lib/alerts";
import { createAdminClient } from "@/lib/supabase/admin";

export async function unsubscribe(formData: FormData) {
  const page = `${(await getLocale()) === "de" ? "/de" : ""}/unsubscribe`;
  const admin = createAdminClient();
  const userId = await personOf(admin, formData.get("t"));
  if (!userId) redirect(page);

  const searchId = formData.get("s");
  if (isUuid(searchId)) {
    const { error } = await admin.from("saved_searches").update({ emails: false }).eq("id", searchId).eq("user_id", userId);
    if (error) throw new Error(error.message);
    redirect(`${page}?done=one`);
  }
  await switchAllOff(admin, userId);
  redirect(`${page}?done=all`);
}
