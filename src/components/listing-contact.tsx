// src/components/listing-contact.tsx
// The contact buttons in a listing page's sidebar box (Charlie's mockups,
// 2026-12-14): WhatsApp (a home's own WhatsApp number, otherwise the
// poster's profile phone when it's a mobile — Terry, 2026-12-14), Email
// the poster, Call, the home's own page on the lister's website, and the
// poster's website. Each shows only when there's something to link to.
// The email's subject names Milhaus.de and the ad, so the poster sees at
// once where it comes from (the owner's side, 2026-12-27).
// The same contact details stay on the poster's card at the bottom of
// the page.

import { useTranslations } from "next-intl";
import { ContactLink } from "@/components/detail-layout";
import { ShareButton } from "@/components/share-button";
import { WhatsAppButton } from "@/components/whatsapp-button";
import type { SellerProfile } from "@/lib/listings";
import { profileWhatsappLink } from "@/lib/whatsapp";

export function ListingContact({
  seller,
  listingTitle,
  listingUrl,
  whatsappHref,
  whatsappLabel,
  externalUrl,
  externalLabel,
  noWhatsapp = false,
}: {
  seller: SellerProfile | null;
  listingTitle: string;
  listingUrl?: string;
  whatsappHref?: string | null;
  whatsappLabel?: string;
  externalUrl?: string | null;
  externalLabel?: string;
  /** No WhatsApp button at all (a home that's already rented or sold). */
  noWhatsapp?: boolean;
}) {
  const t = useTranslations("SellerCard");
  const name = seller?.displayName ?? t("theSeller");
  const phone = seller?.contactPhone ?? null;
  const whatsapp = noWhatsapp
    ? null
    : whatsappHref ??
    profileWhatsappLink(phone, t("whatsappMessage", { title: listingTitle, url: listingUrl ?? "" }).trim(), seller?.contactWhatsapp);

  return (
    <div className="mt-5 flex flex-col gap-2.5">
      {whatsapp && <WhatsAppButton href={whatsapp} label={whatsappLabel ?? t("whatsappButton")} fullWidth />}
      {seller?.contactEmail && (
        <ContactLink
          variant="primary"
          icon="mail"
          href={`mailto:${seller.contactEmail}?subject=${encodeURIComponent(t("emailSubject", { title: listingTitle }))}`}
        >
          {t("emailButton", { name })}
        </ContactLink>
      )}
      {phone && (
        <ContactLink icon="phone" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>
          {t("callButton", { phone })}
        </ContactLink>
      )}
      {externalUrl && externalLabel && (
        <ContactLink icon="globe" href={externalUrl} external>
          {externalLabel} ↗
        </ContactLink>
      )}
      {seller?.websiteUrl && (
        <a
          href={seller.websiteUrl}
          data-contact="website"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 text-center text-sm font-semibold text-olive-deep underline-offset-2 hover:underline"
        >
          {t("visitWebsite")}
        </a>
      )}
      {listingUrl && <ShareButton title={listingTitle} url={listingUrl} />}
    </div>
  );
}
