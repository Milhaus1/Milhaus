// src/components/traffic-section.tsx
// "Your traffic" on My listings (2026-12-28, from the mockup the owner's
// side approved): views and contact clicks in total, per button and per
// ad, for the last 7 or 30 days. The same for every seller, whatever they
// post. Also a dealer's report behind a private link (2026-12-30, see
// traffic-report/[token]/page.tsx).

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { contactClicks, NO_TRAFFIC, type SellerTraffic, TRAFFIC_PERIODS } from "@/lib/traffic";

export type TrafficAd = { id: string; href: string; name: string; detail: string };

/** Ads shown before "Show all": a dealer can have a hundred. */
const TOP_ADS = 10;
/** Enough views that no click at all says something about the ad. */
const HINT_FROM_VIEWS = 50;

const headCell = "px-2.5 py-3 font-semibold text-ink-soft";
const numberCell = "border-t border-canvas-deep px-2.5 py-3 text-right tabular-nums";

function AdTable({ ads, traffic }: { ads: TrafficAd[]; traffic: SellerTraffic }) {
  const t = useTranslations("Traffic");
  const format = new Intl.NumberFormat(useLocale()).format;
  return (
    <div className="overflow-x-auto rounded-md border border-canvas-deep bg-paper">
      <table className="w-full min-w-[620px] text-sm">
        <thead>
          <tr>
            <th scope="col" className={`${headCell} w-[32%] text-left`}>{t("ad")}</th>
            <th scope="col" className={`${headCell} text-right`}>{t("views")}</th>
            <th scope="col" className={`${headCell} text-right`}>{t("clicks")}</th>
            <th scope="col" className={`${headCell} text-right`}>{t("whatsapp")}</th>
            <th scope="col" className={`${headCell} text-right`}>{t("email")}</th>
            <th scope="col" className={`${headCell} text-right`}>{t("phone")}</th>
            <th scope="col" className={`${headCell} text-right`}>{t("website")}</th>
          </tr>
        </thead>
        <tbody>
          {ads.map((ad) => {
            const counts = traffic.byAd.get(ad.id) ?? NO_TRAFFIC;
            const clicks = contactClicks(counts);
            return (
              <tr key={ad.id}>
                <th scope="row" className="border-t border-canvas-deep px-2.5 py-3 text-left font-normal">
                  <Link href={ad.href} className="font-semibold text-ink hover:underline">
                    {ad.name}
                  </Link>
                  <span className="block text-ink-soft">{ad.detail}</span>
                  {counts.views >= HINT_FROM_VIEWS && clicks === 0 && (
                    <span className="mt-1 block font-semibold text-brass-deep">{t("hint")}</span>
                  )}
                </th>
                <td className={`${numberCell} font-semibold text-ink`}>{format(counts.views)}</td>
                <td className={`${numberCell} font-semibold text-ink`}>{clicks}</td>
                <td className={numberCell}>{counts.whatsapp}</td>
                <td className={numberCell}>{counts.email}</td>
                <td className={numberCell}>{counts.phone}</td>
                <td className={numberCell}>{counts.website}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TrafficSection({
  traffic,
  ads,
  path = "/my-listings",
}: {
  traffic: SellerTraffic;
  ads: TrafficAd[];
  /** The page it's on, for the 7 | 30 days switch. */
  path?: string;
}) {
  const t = useTranslations("Traffic");
  const locale = useLocale();
  const format = new Intl.NumberFormat(locale).format;
  const { totals, previous, days } = traffic;
  const clicks = contactClicks(totals);
  const sorted = [...ads].sort((a, b) => {
    const x = traffic.byAd.get(a.id) ?? NO_TRAFFIC;
    const y = traffic.byAd.get(b.id) ?? NO_TRAFFIC;
    return y.views - x.views || contactClicks(y) - contactClicks(x);
  });
  const change = (now: number, before: number) =>
    t("change", { days, change: `${now >= before ? "+" : "−"}${format(Math.abs(now - before))}` });

  return (
    <section id="traffic" className="mb-10">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-ink">{t("heading")}</h2>
        <div className="flex gap-2">
          {TRAFFIC_PERIODS.map((period) => (
            <Link
              key={period}
              href={`${path}?traffic=${period}`}
              scroll={false}
              aria-current={period === days ? "true" : undefined}
              className={`rounded-md border border-ink px-4 py-2.5 text-sm font-semibold ${
                period === days ? "bg-ink text-paper" : "text-ink hover:bg-canvas-deep/50"
              }`}
            >
              {t("lastDays", { days: period })}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid overflow-hidden rounded-md border border-canvas-deep sm:grid-cols-2">
        <div className="bg-paper p-5">
          <p className="text-sm font-semibold text-ink-soft">{t("viewsTotal")}</p>
          <p className="font-display text-4xl font-semibold tabular-nums text-ink">{format(totals.views)}</p>
          {previous && <p className="text-sm text-ink-soft">{change(totals.views, previous.views)}</p>}
        </div>
        <div className="bg-ink p-5 text-paper">
          <p className="text-sm font-semibold">{t("clicksTotal")}</p>
          <p className="font-display text-4xl font-semibold tabular-nums">{format(clicks)}</p>
          {previous && <p className="text-sm text-canvas-deep">{change(clicks, previous.contacts)}</p>}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["whatsapp", "email", "phone", "website"] as const).map((key) => (
          <div key={key} className="rounded-md border border-canvas-deep bg-paper px-4 py-3">
            <dt className="text-sm font-semibold text-ink-soft">{t(key)}</dt>
            <dd className="font-display text-2xl font-semibold tabular-nums text-ink">{format(totals[key])}</dd>
          </div>
        ))}
      </dl>
      {traffic.startedOn && (
        <p className="mt-3 text-sm font-semibold text-ink-soft">
          {t("startedOn", { date: new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(traffic.startedOn)) })}
        </p>
      )}
      <p className="mt-3 text-sm text-ink-soft">{t("explain")}</p>
      {totals.views === 0 && clicks === 0 && <p className="mt-1 text-sm font-semibold text-ink-soft">{t("empty")}</p>}

      {sorted.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 font-semibold text-ink">{t("perAd")}</h3>
          <AdTable ads={sorted.slice(0, TOP_ADS)} traffic={traffic} />
          {sorted.length > TOP_ADS && (
            <details className="mt-3">
              <summary className="cursor-pointer py-2 text-sm font-semibold text-olive-deep hover:underline">
                {t("showRest", { count: sorted.length - TOP_ADS })}
              </summary>
              <div className="mt-2">
                <AdTable ads={sorted.slice(TOP_ADS)} traffic={traffic} />
              </div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
