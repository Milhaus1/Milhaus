// src/app/admin/ads/banner/page.tsx
// Admin → Ads → Add a Special Offers banner. Changing one is on
// /admin/ads/[id], with the same form.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { saveBanner } from "@/app/admin/ads/banner/actions";
import { BannerForm } from "@/components/banner-form";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Special Offers banner", robots: { index: false, follow: false } };

export default async function AdminNewBannerPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/ads/banner");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[720px] px-5 sm:px-8">
        <Link href="/admin/ads" className="mb-4 inline-block text-ink-soft hover:text-ink">
          ← Back to ad slots
        </Link>
        <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Add a Special Offers banner</h1>
        <p className="mb-4 text-ink-soft">It&apos;s online as soon as you save it, on the Special Offers page and in turns on the homepage.</p>
        <BannerForm action={saveBanner} submitLabel="Save and put online" />
      </div>
    </main>
  );
}
