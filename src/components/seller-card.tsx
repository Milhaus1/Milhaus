// src/components/seller-card.tsx
// The "who's selling this" panel on every listing detail page (rental or
// car) — photo, name, bio, contact info, and their other active
// listings. Public with no sign-in wall, per Charlie's call (modeled on
// bookoo's own seller card): the trust signal here is the profile itself
// being visible, not gating the contact details behind an account.
//
// Kept as one shared component rather than duplicated per detail page —
// a seller's "other listings" can mix any of the four listing types, so
// it renders whichever card type fits each one.

import { useTranslations } from "next-intl";
import Image from "next/image";
import { Avatar } from "@/components/avatar";
import { CarListingCard } from "@/components/car-listing-card";
import { ListingCard } from "@/components/listing-card";
import { ProductListingCard } from "@/components/product-listing-card";
import { ServiceListingCard } from "@/components/service-listing-card";
import { WhatsAppButton } from "@/components/whatsapp-button";
import { Link } from "@/i18n/navigation";
import type { Listing } from "@/lib/types";
import type { SellerProfile } from "@/lib/listings";
import { profileWhatsappLink } from "@/lib/whatsapp";

const PHOTO_GRADIENTS = [
  "linear-gradient(135deg,#D8C9A8,#A9AE83)",
  "linear-gradient(135deg,#C3B79D,#8C9873)",
  "linear-gradient(135deg,#CBBBA0,#8E7C63)",
  "linear-gradient(135deg,#D3C6A6,#9AA37E)",
];

export function SellerCard({
  seller,
  ownerId,
  listingTitle,
  listingUrl,
  otherListings,
}: {
  seller: SellerProfile;
  ownerId: string;
  listingTitle: string;
  /** Full link to this post, put in the WhatsApp message. */
  listingUrl?: string;
  otherListings: Listing[];
}) {
  const t = useTranslations("SellerCard");
  const name = seller.displayName ?? t("theSeller");
  // A mobile number gets the green WhatsApp button (Terry, 2026-12-14 —
  // the bare number wasn't obviously clickable); see profileWhatsappLink.
  const whatsappHref = profileWhatsappLink(
    seller.contactPhone,
    t("whatsappMessage", { title: listingTitle, url: listingUrl ?? "" }).trim(),
    seller.contactWhatsapp,
  );

  return (
    <div className="mt-8 rounded-md border border-canvas-deep bg-paper p-5">
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={name} photoUrl={seller.photoUrl} size="md" square={seller.sellerType === "business"} />

        <div className="min-w-0 flex-1">
          <p className="font-body text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
            {t("postedBy")}
          </p>
          <Link
            href={`/sellers/${ownerId}`}
            className="font-body text-lg font-semibold text-ink hover:underline"
          >
            {name}
          </Link>
          {/* Private seller or business (2026-11-09 legal pass): § 312l
              BGB / Art. 6a of the EU consumer rights directive make a
              marketplace say whether the other side is a trader, based
              on their own declaration. Only a real declaration is shown
              (see SellerProfile.sellerType) — labelling everyone who
              didn't tick "I'm an individual" as a business mislabelled
              ordinary families. A private seller also gets the required
              warning that EU consumer rights don't apply to buying from
              them. */}
          {seller.sellerType && (
            <p className="mt-1">
              <span className="rounded-[3px] bg-canvas-deep/70 px-1.5 py-0.5 font-body text-[0.62rem] font-semibold uppercase tracking-wider text-ink-soft">
                {seller.sellerType === "private" ? t("privateSeller") : t("businessSeller")}
              </span>
            </p>
          )}
          {seller.sellerType === "private" && <p className="mt-1 text-xs text-ink-soft/80">{t("privateSellerNote")}</p>}
          {seller.bio && <p className="mt-1.5 text-sm text-ink-soft">{seller.bio}</p>}
          {(seller.businessLogoUrl || seller.websiteUrl) && (
            <div className="mt-1.5 flex items-center gap-2">
              {seller.businessLogoUrl && (
                <Image
                  src={seller.businessLogoUrl}
                  alt=""
                  width={20}
                  height={20}
                  className="h-5 w-5 flex-none rounded border border-canvas-deep object-contain"
                />
              )}
              {seller.websiteUrl && (
                <a
                  href={seller.websiteUrl}
                  data-contact="website"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-olive-deep hover:underline"
                >
                  {t("visitWebsite")}
                </a>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3">
            {seller.contactEmail && (
              <a
                data-contact="email"
                href={`mailto:${seller.contactEmail}?subject=${encodeURIComponent(t("emailSubject", { title: listingTitle }))}`}
                className="inline-block rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-paper transition-[transform,box-shadow] hover:-translate-y-px hover:bg-brass-deep"
              >
                {t("emailButton", { name })}
              </a>
            )}
            {whatsappHref && <WhatsAppButton href={whatsappHref} label={t("whatsappButton")} />}
            {seller.contactPhone && (
              <a
                data-contact="phone"
                href={`tel:${seller.contactPhone.replace(/[^+\d]/g, "")}`}
                className="text-sm font-semibold text-ink-soft hover:text-ink"
              >
                {seller.contactPhone}
              </a>
            )}
          </div>
        </div>
      </div>

      {otherListings.length > 0 && (
        <div className="mt-6 border-t border-canvas-deep pt-5">
          <p className="mb-3 font-body text-[0.68rem] uppercase tracking-wider text-ink-soft/75">
            {t("moreFromSeller", { name })}
          </p>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {otherListings.map((listing, index) => {
              const photoGradient = PHOTO_GRADIENTS[index % PHOTO_GRADIENTS.length];
              switch (listing.type) {
                case "car":
                  return <CarListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
                case "product":
                  return <ProductListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
                case "service":
                  return <ServiceListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
                default:
                  return <ListingCard key={listing.id} listing={listing} photoGradient={photoGradient} />;
              }
            })}
          </div>
        </div>
      )}
    </div>
  );
}
