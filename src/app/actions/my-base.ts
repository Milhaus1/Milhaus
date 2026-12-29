// src/app/actions/my-base.ts
// Remembers or forgets the visitor's base (see src/lib/my-base.ts).

"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { BASE_NAMES } from "@/lib/bases";
import { MY_BASE_COOKIE } from "@/lib/my-base";

export async function setMyBase(base: string) {
  const store = await cookies();
  if ((BASE_NAMES as readonly string[]).includes(base)) {
    store.set(MY_BASE_COOKIE, base, { maxAge: 60 * 60 * 24 * 365, sameSite: "lax", path: "/" });
  } else {
    store.delete(MY_BASE_COOKIE);
  }
  revalidatePath("/", "layout");
}
