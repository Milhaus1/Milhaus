// src/lib/my-base.ts
// "My base" (the owner's side, 2026-12-29): a visitor picks their base once
// and what's near it comes first on the homepage and on Homes, Cars and
// Buy & Sell. It only changes the order, nothing is hidden; the Base filter
// is still there for that. Kept in a cookie in the visitor's own browser,
// set only when they pick a base and gone when they pick "All bases".

import { cookies } from "next/headers";
import { BASE_NAMES, DEFAULT_RADIUS_KM, isNearBase, type Placeable } from "@/lib/bases";

export const MY_BASE_COOKIE = "milhaus-base";

/** The base this visitor picked, or null. */
export async function getMyBase(): Promise<string | null> {
  const value = (await cookies()).get(MY_BASE_COOKIE)?.value ?? "";
  return (BASE_NAMES as readonly string[]).includes(value) ? value : null;
}

/** Near the base first; otherwise the order stays as it was. */
export function nearFirst<T extends Placeable>(items: T[], base: string | null): T[] {
  if (!base) return items;
  const near = (item: T) => isNearBase(item, base, DEFAULT_RADIUS_KM);
  return [...items.filter(near), ...items.filter((item) => !near(item))];
}
