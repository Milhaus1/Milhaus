// src/app/admin/social/page.tsx
// Admin → Instagram photos (the owner's side, 2026-12-29): which live ads
// may be shown on Milhaus's Instagram and Facebook, with their photos to
// open and save. An ad counts as yes when its poster said so, or when it's
// a dealer's with a written OK noted in Admin → Dealers. A no on the ad
// itself always wins.

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { setSocialOk } from "@/app/admin/social/actions";
import { LISTING_SELECT, mapRow } from "@/lib/listings";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";

export const metadata: Metadata = { title: "Instagram photos" };

const PAGE = { rental: "listings", car: "cars", product: "products", service: "services" } as const;
const button = "min-h-11 rounded-md border border-canvas-deep px-4 text-sm font-semibold text-ink-soft hover:border-ink hover:text-ink";

function Answer({ id, ok, label }: { id: string; ok: boolean; label: string }) {
  return (
    <form action={setSocialOk}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="ok" value={String(ok)} />
      <button type="submit" className={button}>
        {label}
      </button>
    </form>
  );
}

export default async function AdminSocialPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/social");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  const [{ data: rows, error }, { data: dealers }] = await Promise.all([
    supabase.from("listings").select(LISTING_SELECT).eq("status", "active").order("created_at", { ascending: false }).limit(1000),
    supabase.from("dealers").select("id").not("social_note", "is", null),
  ]);
  if (error) throw new Error(error.message);
  const live = (rows ?? []).map(mapRow).filter((listing) => listing.photos.length > 0);
  const dealersOk = new Set((dealers ?? []).map((dealer) => dealer.id as string));
  const allowed = live.filter((listing) => listing.socialOk ?? dealersOk.has(listing.ownerId));
  const declined = live.filter((listing) => listing.socialOk === false);
  const notAsked = live.filter((listing) => listing.socialOk === null && !dealersOk.has(listing.ownerId));

  const money = (listing: Listing) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: listing.type === "rental" ? "EUR" : "USD", maximumFractionDigits: 0 }).format(
      listing.priceEurMonth,
    );
  const line = (listing: Listing) => (
    <div className="min-w-0">
      <Link href={`/${PAGE[listing.type]}/${listing.id}`} className="font-semibold text-ink hover:text-brass">
        {listing.title}
      </Link>
      <p className="text-sm text-ink-soft">{[listing.priceEurMonth > 1 ? money(listing) : null, listing.city].filter(Boolean).join(" · ")}</p>
    </div>
  );

  return (
    <main className="flex-1 py-14">
      <div className="mx-auto max-w-[1120px] px-5 sm:px-8">
        <Link href="/admin" className="mb-4 inline-block text-sm text-ink-soft hover:text-ink">
          ← Admin
        </Link>
        <h1 className="mb-2 font-display text-3xl font-semibold text-ink">Instagram photos</h1>
        <p className="mb-8 max-w-[62ch] text-ink-soft">
          These are the live ads you may show on Milhaus&apos;s Instagram and Facebook. Leave out or blur faces, number plates
          and house numbers. If someone tells you to stop, click &ldquo;They said no&rdquo; and delete your post.
        </p>

        <h2 className="mb-4 font-display text-xl font-semibold text-ink">You may use ({allowed.length})</h2>
        {allowed.length === 0 && <p className="mb-8 text-ink-soft">None yet. New ads show up here as soon as they&apos;re posted.</p>}
        <ul className="mb-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {allowed.map((listing) => (
            <li key={listing.id} className="flex flex-col gap-3 rounded-md border border-canvas-deep bg-paper p-4">
              <div className="relative aspect-[3/2] overflow-hidden rounded-md">
                <Image src={listing.photos[0]} alt="" fill sizes="384px" className="object-cover" />
              </div>
              {line(listing)}
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                <span className="text-ink-soft">Open photo:</span>
                {listing.photos.map((photo, index) => (
                  <a key={photo} href={photo} target="_blank" rel="noopener noreferrer" className="font-semibold text-brass underline">
                    {index + 1}
                  </a>
                ))}
              </p>
              <Answer id={listing.id} ok={false} label="They said no" />
            </li>
          ))}
        </ul>

        <h2 className="mb-2 font-display text-xl font-semibold text-ink">Not asked yet ({notAsked.length})</h2>
        <p className="mb-4 max-w-[62ch] text-ink-soft">
          Don&apos;t use these. They were posted before the question was on the form. People are asked when they next edit their ad.
          If someone agrees by email, keep the email and click &ldquo;They said yes&rdquo;. For a dealer, note it once in{" "}
          <Link href="/admin/dealers" className="font-semibold text-brass underline">
            Dealers
          </Link>
          .
        </p>
        <ul className="mb-12 divide-y divide-canvas-deep rounded-md border border-canvas-deep bg-paper empty:hidden">
          {notAsked.map((listing) => (
            <li key={listing.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              {line(listing)}
              <Answer id={listing.id} ok label="They said yes" />
            </li>
          ))}
        </ul>

        <h2 className="mb-4 font-display text-xl font-semibold text-ink">Said no ({declined.length})</h2>
        <ul className="divide-y divide-canvas-deep rounded-md border border-canvas-deep bg-paper empty:hidden">
          {declined.map((listing) => (
            <li key={listing.id} className="px-4 py-3">
              {line(listing)}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
