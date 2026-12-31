// src/app/[locale]/post-event/page.tsx
// "Add your event – free" (the owner's side, 2026-12-29), for organizers
// and anyone in the community. No account needed, and only what the list
// shows. What's sent in appears after approval, see ./actions.ts.

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { submitEvent } from "@/app/[locale]/post-event/actions";
import { KeepForm } from "@/components/keep-form";
import { Link } from "@/i18n/navigation";
import { BASE_NAMES } from "@/lib/bases";
import { eventDay } from "@/lib/event-times";
import { EVENT_TYPES } from "@/lib/events";
import { getMyBase } from "@/lib/my-base";

const label = "mb-1.5 block font-semibold text-ink";
const input =
  "h-12 w-full rounded-md border border-ink-soft/30 bg-white px-3.5 text-base text-ink placeholder:text-ink-soft/60 focus:border-ink focus:outline-2 focus:outline-ink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("PostEventPage");
  return { title: t("heading"), robots: { index: false, follow: false } };
}

export default async function PostEventPage() {
  const t = await getTranslations("PostEventPage");
  const tType = await getTranslations("EventCategories");
  const [myBase, today] = [await getMyBase(), eventDay(new Date())];
  const optional = <span className="font-normal text-ink-soft"> {t("optional")}</span>;

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-[640px] px-5 py-10 sm:px-8 lg:py-14">
        <Link href="/events" className="mb-5 inline-block text-ink-soft hover:text-ink">
          ← {t("back")}
        </Link>
        <h1 className="font-display text-[clamp(1.6rem,7vw,2.1rem)] font-bold tracking-tight text-ink">{t("heading")}</h1>
        <p className="mb-8 mt-2 text-lg text-ink-soft">{t("intro")}</p>

        <KeepForm
          action={submitEvent}
          submitLabel={t("send")}
          busyLabel={t("sending")}
          success={
            <div className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(16,24,66,0.07)]">
              <h2 className="font-display text-xl font-bold text-ink">{t("sentHeading")}</h2>
              <p className="mt-1 text-ink-soft">{t("sentBody")}</p>
              <Link href="/events" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-brass px-6 font-semibold text-paper hover:bg-brass-deep">
                {t("back")}
              </Link>
            </div>
          }
        >
          <div>
            <label htmlFor="title" className={label}>{t("title")}</label>
            <input id="title" name="title" required maxLength={200} placeholder={t("titlePlaceholder")} className={input} />
          </div>

          <div>
            <label htmlFor="titleGerman" className={label}>
              {t("titleGerman")}
              {optional}
            </label>
            <input id="titleGerman" name="titleGerman" lang="de" maxLength={200} placeholder={t("titleGermanPlaceholder")} className={input} />
          </div>

          <fieldset>
            <legend className={label}>{t("type")}</legend>
            <div className="flex flex-wrap gap-2">
              {EVENT_TYPES.map((type) => (
                <label
                  key={type}
                  className="flex min-h-11 cursor-pointer items-center rounded-full border border-ink-soft/30 bg-white px-4 text-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink"
                >
                  <input type="radio" name="category" value={type} required className="sr-only" />
                  {tType(type)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="startDate" className={label}>{t("firstDay")}</label>
              <input id="startDate" name="startDate" type="date" required min={today} className={input} />
            </div>
            <div>
              <label htmlFor="endDate" className={label}>{t("lastDay")}{optional}</label>
              <input id="endDate" name="endDate" type="date" min={today} className={input} />
            </div>
            <div>
              <label htmlFor="startTime" className={label}>{t("from")}{optional}</label>
              <input id="startTime" name="startTime" type="time" className={input} />
            </div>
            <div>
              <label htmlFor="endTime" className={label}>{t("until")}{optional}</label>
              <input id="endTime" name="endTime" type="time" className={input} />
            </div>
            <label className="flex min-h-11 items-start gap-3 text-ink sm:col-span-2">
              <input type="checkbox" name="weekly" className="mt-0.5 h-5 w-5 flex-none accent-ink" />
              <span>
                {t("weekly")}
                <span className="block text-ink-soft">{t("weeklyHint")}</span>
              </span>
            </label>
            <div>
              <label htmlFor="venue" className={label}>{t("venue")}{optional}</label>
              <input id="venue" name="venue" maxLength={200} placeholder={t("venuePlaceholder")} className={input} />
            </div>
            <div>
              <label htmlFor="city" className={label}>{t("city")}</label>
              <input id="city" name="city" required maxLength={200} autoComplete="off" className={input} />
            </div>
          </div>

          <div>
            <label htmlFor="base" className={label}>{t("base")}{optional}</label>
            <select id="base" name="base" defaultValue={myBase ?? ""} className={input}>
              <option value="">{t("noBase")}</option>
              {BASE_NAMES.map((base) => (
                <option key={base} value={base}>{base}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="organizerUrl" className={label}>{t("link")}</label>
            {/* Not type="url": that refuses "www.example.de" without https://. */}
            <input id="organizerUrl" name="organizerUrl" inputMode="url" autoCapitalize="none" required maxLength={500} placeholder="www.example.de" className={input} />
          </div>

          <div className="hidden" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input id="website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
        </KeepForm>
      </div>
    </main>
  );
}
