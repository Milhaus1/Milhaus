// src/app/admin/events/new/page.tsx
// Admin's "add an event" form — plain fields Charlie types in by hand,
// same reasoning as /admin/businesses/new (he's hand-curating a public
// calendar, not reviewing self-serve submissions). Cover photo + a
// gallery of additional pictures upload as real files (not pasted URLs
// like businesses' logo/cover fields) since there's no existing
// precedent he'd already be used to, and a file picker is simpler for a
// non-technical user than finding somewhere to host an image first.

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createEvent } from "@/app/admin/events/actions";
import { EventTimeFields } from "@/app/admin/events/event-time-fields";
import { KeepForm } from "@/components/keep-form";
import { BASE_NAMES } from "@/lib/bases";
import { EVENT_CATEGORIES, EVENT_CATEGORY_ADMIN_LABELS } from "@/lib/events";
import { isAdminRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Add an event",
  robots: { index: false, follow: false },
};

const labelClass = "mb-1 block font-mono text-[0.68rem] uppercase tracking-wider text-ink-soft/75";
const inputClass =
  "w-full rounded-md border border-canvas-deep bg-paper px-3 py-2 text-[0.95rem] text-charcoal placeholder:text-charcoal/40 focus:border-olive focus:outline-none";

export default async function AdminNewEventPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/admin/events/new");

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isAdminRole(profile?.role)) redirect("/");

  return (
    <main className="flex-1 py-14">
      <div className="mx-auto max-w-160 px-8">
        <Link href="/admin/events" className="mb-6 inline-block text-sm text-ink-soft hover:text-ink">
          ← Back to events
        </Link>
        <h1 className="mb-2 font-display text-3xl font-semibold text-ink">Add an event</h1>
        <p className="mb-8 text-ink-soft">Shows up on the public Events page right away.</p>

        <KeepForm action={createEvent} submitLabel="Save event" busyLabel="Saving…">
          <div>
            <label htmlFor="title" className={labelClass}>
              Title
            </label>
            <input id="title" name="title" required className={inputClass} />
          </div>

          <div>
            <label htmlFor="titleGerman" className={labelClass}>
              German name (optional)
            </label>
            <input id="titleGerman" name="titleGerman" lang="de" maxLength={200} placeholder="e.g. Stuttgarter Frühlingsfest" className={inputClass} />
            <p className="mt-1 text-sm text-ink-soft">Shown in small gray letters under the title.</p>
          </div>

          <div>
            <label htmlFor="category" className={labelClass}>
              Category
            </label>
            {/* Charlie's ask, 2026-11-09 — what visitors filter by under
                "Type" on /events. */}
            <select id="category" name="category" required defaultValue="" className={inputClass}>
              <option value="" disabled>
                Choose a category…
              </option>
              {EVENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {EVENT_CATEGORY_ADMIN_LABELS[category]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="description" className={labelClass}>
              About the event
            </label>
            <textarea id="description" name="description" rows={4} className={inputClass} />
          </div>

          {/* The event page's Location and Good to know sections (Terry,
              2026-12-14). Both optional. */}
          <div>
            <label htmlFor="locationDetails" className={labelClass}>
              Location (optional)
            </label>
            <textarea
              id="locationDetails"
              name="locationDetails"
              rows={3}
              maxLength={5000}
              placeholder="Venue and address, parking, how to get there."
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="goodToKnow" className={labelClass}>
              Good to know (optional)
            </label>
            <textarea
              id="goodToKnow"
              name="goodToKnow"
              rows={3}
              maxLength={5000}
              placeholder="Tickets and prices, ID needed on base, what to bring."
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="organizerName" className={labelClass}>
                Organizer name
              </label>
              <input id="organizerName" name="organizerName" className={inputClass} />
              <p className="mt-1 text-xs text-ink-soft/75">
                Don&apos;t know who runs it? Leave this empty and the website&apos;s address is shown instead.
              </p>
            </div>
            <div>
              <label htmlFor="organizerUrl" className={labelClass}>
                Organizer link
              </label>
              <input
                id="organizerUrl"
                name="organizerUrl"
                inputMode="url"
                placeholder="www.example.de"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="venue" className={labelClass}>
              Place (optional)
            </label>
            <input id="venue" name="venue" maxLength={200} placeholder="e.g. Haus des Waldes, Königsträßle 74" className={inputClass} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="city" className={labelClass}>
                City
              </label>
              <input id="city" name="city" required className={inputClass} />
            </div>
            <div>
              <label htmlFor="base" className={labelClass}>
                Nearest base
              </label>
              <select id="base" name="base" defaultValue="" className={inputClass}>
                <option value="">Not base-specific</option>
                {BASE_NAMES.map((base) => (
                  <option key={base} value={base}>
                    {base}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <EventTimeFields />

          <div>
            <label htmlFor="coverImage" className={labelClass}>
              Cover photo (optional)
            </label>
            <input
              id="coverImage"
              name="coverImage"
              type="file"
              accept="image/*"
              className="w-full text-sm text-ink-soft file:mr-3 file:rounded-md file:border-0 file:bg-canvas-deep file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink"
            />
          </div>

          <div>
            <label htmlFor="photos" className={labelClass}>
              More pictures (optional)
            </label>
            <input
              id="photos"
              name="photos"
              type="file"
              accept="image/*"
              multiple
              className="w-full text-sm text-ink-soft file:mr-3 file:rounded-md file:border-0 file:bg-canvas-deep file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink"
            />
          </div>
        </KeepForm>
      </div>
    </main>
  );
}
