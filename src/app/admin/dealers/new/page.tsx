// src/app/admin/dealers/new/page.tsx
// Admin → Dealers → Add dealer (2026-12-28).

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { NewDealerForm } from "@/components/dealer-form";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Add dealer",
  robots: { index: false, follow: false },
};

export default async function NewDealerPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/dealers/new");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  return (
    <main className="flex-1 py-12">
      <div className="mx-auto max-w-[900px] px-8 max-sm:px-4">
        <Link href="/admin/dealers" className="mb-2 inline-block text-sm text-ink-soft hover:text-ink">
          ← Dealers
        </Link>
        <h1 className="mb-1 font-display text-3xl font-semibold text-ink">Add dealer</h1>
        <p className="mb-6 max-w-[65ch] text-ink-soft">
          Visitors see this as the seller on every one of their cars. The dealer gets no email about it, and can only sign
          in once you allow it.
        </p>
        <NewDealerForm />
      </div>
    </main>
  );
}
