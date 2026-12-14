// src/components/listing-contact.tsx
// The contact buttons in a listing page's sidebar box (Charlie's mockups,
// 2026-12-14): WhatsApp (homes, when the lister added a number), Email
// the poster, Call, the home's own page on the lister's website, and the
// poster's website. Each shows only when there's something to link to.
// The same contact details stay on the poster's card at the bottom of
// the page.

import { useTranslations } from "next-intl";
import { ContactLink } from "@/components/detail-layout";
import { WhatsAppButton } from "@/components/whatsapp-button";
import type { SellerProfile } from "@/lib/listings";

export function ListingContact({
  seller,
  listingTitle,
  whatsappHref,
  whatsappLabel,
  externalUrl,
  externalLabel,
}: {
  seller: SellerProfile | null;
  listingTitle: string;
  whatsappHref?: string | null;
  whatsappLabel?: string;
  externalUrl?: string | null;
  externalLabel?: string;
}) {
  const t = useTranslations("SellerCard");
  const name = seller?.displayName ?? t("theSeller");
  const phone = seller?.contactPhone ?? null;

  return (
    <div className="mt-5 flex flex-col gap-2.5">
      {whatsappHref && whatsappLabel && <WhatsAppButton href={whatsappHref} label={whatsappLabel} fullWidth />}
      {seller?.contactEmail && (
        <ContactLink
          variant="primary"
          icon="mail"
          href={`mailto:${seller.contactEmail}?subject=${encodeURIComponent(`About: ${listingTitle}`)}`}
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
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 text-center text-sm font-semibold text-olive-deep underline-offset-2 hover:underline"
        >
          {t("visitWebsite")}
        </a>
      )}
    </div>
  );
}
