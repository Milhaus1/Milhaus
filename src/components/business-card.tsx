// src/components/business-card.tsx
// A business on Services: cover photo, logo on its corner, name, what it
// does and where, a promotion, two lines of text and its contact icons.
// Photo-forward at Charlie's ask; since 2026-12-31 in the calm look of the
// homes', cars' and items' cards (the owner's side: "look alike"): rounded
// photo, plain text under it, no box around everything. Leads to the
// business's own page (src/app/[locale]/businesses/[id]).

import Image from "next/image";
import { useTranslations } from "next-intl";
import { BUSINESS_CATEGORY_LABELS, type Business } from "@/lib/businesses";
import { BusinessSocialLinks } from "@/components/business-social-links";
import { CardPhoto } from "@/components/card-photo";
import { Link } from "@/i18n/navigation";

const PHOTO_GRADIENT = "linear-gradient(135deg,#C3B79D,#8C9873)";

export function BusinessCard({
  business,
  priority,
}: {
  business: Business;
  /** Set on whichever card in a row is the actual LCP candidate — see
   * ListingCard's same prop for why this isn't just "index 0". */
  priority?: boolean;
}) {
  const t = useTranslations("BusinessCard");

  return (
    <div className="group relative">
      <Link href={`/businesses/${business.id}`} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
        <CardPhoto
          src={business.coverImageUrl ?? undefined}
          alt=""
          label={business.isFeatured ? t("featuredBadge") : null}
          gradient={PHOTO_GRADIENT}
          noPhotoLabel={t("noPhotoYet")}
          aspectClassName="aspect-[3/2]"
          priority={priority}
        />
        <div className="flex items-start gap-3.5 px-0.5 pt-3.5">
          {business.logoUrl ? (
            <Image
              src={business.logoUrl}
              alt=""
              width={64}
              height={64}
              className="relative -mt-9 ml-2.5 h-16 w-16 flex-none rounded-xl bg-white object-contain p-1 shadow-[0_2px_10px_rgba(16,24,66,0.2)]"
            />
          ) : (
            <span className="relative -mt-9 ml-2.5 flex h-16 w-16 flex-none items-center justify-center rounded-xl bg-ink font-display text-2xl font-bold text-paper shadow-[0_2px_10px_rgba(16,24,66,0.2)]">
              {business.name.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[1.1rem] font-bold leading-snug text-ink">{business.name}</p>
            <p className="mt-0.5 text-[0.92rem] leading-snug text-ink-soft">
              {[BUSINESS_CATEGORY_LABELS[business.category], business.city, business.rating != null && `★ ${business.rating.toFixed(1)}`].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        {business.promotion && <p className="mt-2.5 px-0.5 font-semibold text-brass">{business.promotion}</p>}
        {business.description && <p className="mt-2 line-clamp-2 px-0.5 text-[0.95rem] leading-relaxed text-ink-soft">{business.description}</p>}
      </Link>

      <div className="px-0.5 pt-3">
        <BusinessSocialLinks business={business} size="md" />
      </div>
    </div>
  );
}
