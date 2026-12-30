// src/components/detail-page.tsx
// The livelier look of a car's, home's and item's page (the owner's side,
// 2026-12-30: "a little boring, needs a bit more life"; cars first, homes
// and Buy & Sell the same day). The three pages only say what's in it; how
// it looks is decided here, so they stay alike.
//
// Top to bottom: large photos with the heart, title, facts with icons, text
// in white cards, the seller, then rows of similar ads. The contact box
// stays in view on the right, and comes straight after the title on a
// phone (Charlie's mockup, 2026-12-14; see detail-layout.tsx).

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { CarListingCard } from "@/components/car-listing-card";
import { DetailColumns, DetailIconSvg, type DetailIcon } from "@/components/detail-layout";
import { FavoriteButton } from "@/components/favorite-button";
import { ListingCard } from "@/components/listing-card";
import { ListingContact } from "@/components/listing-contact";
import { MobileContactBar } from "@/components/mobile-contact-bar";
import { NoPhotoPlaceholder } from "@/components/no-photo-placeholder";
import { PhotoShowcase } from "@/components/photo-showcase";
import { ProductListingCard } from "@/components/product-listing-card";
import { ReportListingButton } from "@/components/report-listing-button";
import { SellerCard } from "@/components/seller-card";
import { ServiceListingCard } from "@/components/service-listing-card";
import { Link } from "@/i18n/navigation";
import type { SellerProfile } from "@/lib/listings";
import type { Listing } from "@/lib/types";
import { profileWhatsappLink } from "@/lib/whatsapp";

const GRADIENT = "linear-gradient(135deg,#D8C9A8,#A9AE83)";
const card = "rounded-3xl bg-white p-5 shadow-[0_2px_14px_rgba(16,24,66,0.07)] sm:p-7";

export type IconFact = { icon: DetailIcon; value: ReactNode; label: string };

export function DetailPage({
  listing,
  name,
  photoAlt,
  url,
  path,
  back,
  labels,
  subtitle,
  place,
  price,
  shortPrice,
  priceNotes,
  isGone,
  facts,
  sections,
  sectionsAfterContact,
  seller,
  whatsappHref,
  whatsappLabel,
  externalUrl,
  externalLabel,
  viewCount,
  rows,
  favoriteIds,
}: {
  listing: Listing;
  /** The heading, and what messages to the seller call it. */
  name: string;
  photoAlt?: string;
  /** Full address, for messages and sharing. */
  url: string;
  /** Same without the domain. */
  path: string;
  back: { href: string; label: string };
  /** Dark labels above the title ("New", "Sold"). */
  labels: string[];
  subtitle?: string | null;
  place: string;
  price: ReactNode;
  /** For the bar at the bottom of a phone. */
  shortPrice: string;
  priceNotes?: ReactNode;
  /** Sold or rented: no WhatsApp and no bar on a phone. */
  isGone: boolean;
  facts: IconFact[];
  /** <DetailSection>s. */
  sections: ReactNode;
  /** Goes under the contact buttons, in the same box. */
  sectionsAfterContact?: ReactNode;
  seller: SellerProfile | null;
  whatsappHref?: string | null;
  whatsappLabel?: string;
  externalUrl?: string | null;
  externalLabel?: string;
  viewCount?: string | null;
  rows: { heading: string; listings: Listing[]; link: { href: string; label: string } }[];
  favoriteIds: Set<string>;
}) {
  const t = useTranslations("DetailPage");
  const tSeller = useTranslations("SellerCard");
  const sellerName = seller?.displayName ?? null;
  const contactTitle = listing.type === "rental" ? listing.title : name;

  const whatsapp = isGone
    ? null
    : (whatsappHref ?? profileWhatsappLink(seller?.contactPhone ?? null, tSeller("whatsappMessage", { title: contactTitle, url }), seller?.contactWhatsapp));
  const quickContact = isGone
    ? null
    : whatsapp
      ? { href: whatsapp, label: "WhatsApp", kind: "whatsapp" }
      : seller?.contactEmail
        ? { href: `mailto:${seller.contactEmail}?subject=${encodeURIComponent(tSeller("emailSubject", { title: contactTitle }))}`, label: t("emailShort"), kind: "email" }
        : seller?.contactPhone
          ? { href: `tel:${seller.contactPhone.replace(/[^+\d]/g, "")}`, label: t("callShort"), kind: "phone" }
          : null;

  return (
    <>
      <div className="mx-auto max-w-[1280px] sm:px-8">
        <Link href={back.href} className="mb-2 ml-5 inline-flex min-h-11 items-center font-medium text-ink-soft hover:text-ink sm:ml-0">
          {back.label}
        </Link>

        <div className="relative">
          {listing.photos.length > 0 ? (
            <PhotoShowcase photos={listing.photos} alt={photoAlt ?? name} />
          ) : (
            <div className="relative h-64 overflow-hidden sm:rounded-3xl">
              <NoPhotoPlaceholder gradient={GRADIENT} label={t("noPhotoYet")} />
            </div>
          )}
          {/* The heart, as on the card. Its button places itself top right
              of this small box over the large photo. */}
          <div className="absolute right-2 top-2 h-14 w-14 lg:left-3 lg:right-auto">
            <FavoriteButton listingId={listing.id} isFavorited={favoriteIds.has(listing.id)} />
          </div>
        </div>

        <div className="px-5 sm:px-0">
          <DetailColumns
            header={
              <div>
                {labels.length > 0 && (
                  <ul className="mb-3 flex flex-wrap gap-2">
                    {labels.map((label) => (
                      <li key={label} className="rounded-full bg-ink px-3.5 py-1 text-[0.9rem] font-semibold text-white">
                        {label}
                      </li>
                    ))}
                  </ul>
                )}
                <h1 className="font-display text-[clamp(1.85rem,4.6vw,2.75rem)] font-bold leading-[1.1] tracking-tight text-ink [overflow-wrap:anywhere]">{name}</h1>
                {subtitle && <p className="mt-1.5 text-lg leading-snug text-ink-soft sm:text-xl">{subtitle}</p>}
                {place && (
                  <p className="mt-2.5 flex items-start gap-1.5 text-base font-medium text-ink">
                    <DetailIconSvg icon="pin" className="mt-0.5 h-5 w-5 text-brass" />
                    {place}
                  </p>
                )}
              </div>
            }
            sidebar={
              <div id="contact" className="rounded-3xl bg-white p-5 shadow-[0_8px_30px_rgba(16,24,66,0.12)] sm:p-6">
                <p className="font-display text-[2.3rem] font-bold leading-none tracking-tight text-ink">{price}</p>
                {priceNotes}
                {seller && sellerName && (
                  <Link href={`/sellers/${listing.ownerId}`} className="group mt-5 flex items-center gap-3 border-t border-canvas-deep pt-5">
                    <Avatar name={sellerName} photoUrl={seller.photoUrl} size="md" square={seller.sellerType === "business"} />
                    <span className="min-w-0">
                      <span className="block font-semibold leading-snug text-ink group-hover:underline">{sellerName}</span>
                      {seller.sellerType && (
                        <span className="block text-[0.95rem] text-ink-soft">{tSeller(seller.sellerType === "private" ? "privateSeller" : "businessSeller")}</span>
                      )}
                    </span>
                  </Link>
                )}
                {/* The shared buttons, larger and round on these pages. */}
                <div className="[&_a]:min-h-12 [&_a]:rounded-full [&_a]:text-base [&_a[data-contact=website]]:inline-flex [&_a[data-contact=website]]:items-center [&_a[data-contact=website]]:justify-center">
                  <ListingContact
                    seller={seller}
                    listingUrl={url}
                    listingTitle={contactTitle}
                    whatsappHref={whatsappHref}
                    whatsappLabel={whatsappLabel}
                    externalUrl={externalUrl}
                    externalLabel={externalLabel}
                    noWhatsapp={isGone}
                  />
                </div>
                {sectionsAfterContact}
                {viewCount && <p className="mt-3 text-center text-sm text-ink-soft">{viewCount}</p>}
              </div>
            }
          >
            {facts.length > 0 && (
              <dl className={`${card} grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3`}>
                {facts.map((fact) => (
                  <div key={fact.label} className="flex min-w-0 flex-col gap-2.5 xl:flex-row xl:items-center xl:gap-3.5">
                    <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-ink text-white">
                      <DetailIconSvg icon={fact.icon} className="h-6 w-6" />
                    </span>
                    <div className="flex min-w-0 flex-col-reverse">
                      <dt className="text-[0.92rem] leading-snug text-ink-soft">{fact.label}</dt>
                      <dd className="text-[1.08rem] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{fact.value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            )}

            {sections}

            {seller && (
              <div className="[&_a[data-contact]]:rounded-full [&>div]:rounded-3xl [&>div]:border-0 [&>div]:bg-white [&>div]:p-5 [&>div]:shadow-[0_2px_14px_rgba(16,24,66,0.07)] sm:[&>div]:p-7">
                <SellerCard seller={seller} ownerId={listing.ownerId} listingTitle={contactTitle} listingUrl={url} otherListings={[]} />
              </div>
            )}
            <ReportListingButton listingId={listing.id} returnPath={path} />
          </DetailColumns>
        </div>

        {rows
          .filter((row) => row.listings.length > 0)
          .map((row) => (
            <ListingRow key={row.heading} {...row} favoriteIds={favoriteIds} />
          ))}
      </div>

      {quickContact && (
        <MobileContactBar watch="contact">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-display text-xl font-bold leading-tight text-ink">{shortPrice}</p>
              <p className="truncate text-[0.95rem] text-ink-soft">{name}</p>
            </div>
            <a
              href={quickContact.href}
              data-contact={quickContact.kind}
              {...(quickContact.kind === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className={`flex min-h-12 flex-none items-center rounded-full px-6 font-semibold text-white ${quickContact.kind === "whatsapp" ? "bg-[#0B7A55]" : "bg-brass"}`}
            >
              {quickContact.label}
            </a>
          </div>
        </MobileContactBar>
      )}
    </>
  );
}

export function DetailSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className={`mt-6 ${card}`}>
      <h2 className="mb-4 font-display text-[1.45rem] font-bold tracking-tight text-ink">{heading}</h2>
      {children}
    </section>
  );
}

/** Short words as rounded chips (packages, bases, what's nearby). */
export function Chips({ items, label }: { items: string[]; label?: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="rounded-full bg-canvas-deep/70 px-4 py-1.5 text-base font-medium text-ink">
          {item}
        </li>
      ))}
    </ul>
  );
}

/** A row of ads that swipes sideways on a phone, like the homepage's. */
function ListingRow({ heading, listings, link, favoriteIds }: { heading: string; listings: Listing[]; link: { href: string; label: string }; favoriteIds: Set<string> }) {
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4 px-5 sm:px-0">
        <h2 className="font-display text-[1.45rem] font-bold leading-tight tracking-tight text-ink sm:text-[1.75rem]">{heading}</h2>
        <Link href={link.href} className="flex-none font-semibold text-brass underline-offset-4 hover:underline">
          {link.label}
        </Link>
      </div>
      <div className="flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] *:w-[74vw] *:max-w-[300px] *:flex-none *:snap-start sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:*:w-auto sm:*:max-w-none lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        {listings.map((listing) => {
          const props = { listing, photoGradient: GRADIENT, isFavorited: favoriteIds.has(listing.id) };
          // A seller's other ads can be of any kind.
          if (listing.type === "car") return <CarListingCard key={listing.id} {...props} aspectClassName="aspect-[3/2]" />;
          if (listing.type === "product") return <ProductListingCard key={listing.id} {...props} aspectClassName="aspect-[3/2]" />;
          if (listing.type === "service") return <ServiceListingCard key={listing.id} listing={listing} photoGradient={GRADIENT} />;
          return <ListingCard key={listing.id} {...props} aspectClassName="aspect-[3/2]" />;
        })}
      </div>
    </section>
  );
}
