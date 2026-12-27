// src/components/whatsapp-button.tsx
// The "Message on WhatsApp" button on home and business pages. Terry,
// 2026-12-14: it should look like a WhatsApp button (the WhatsApp logo,
// in green) so people recognise it at a glance — the first version was
// the site's red with a generic chat icon. WhatsApp's own bright green
// (#25D366) with white text is too faint to read (contrast about 2:1), so
// this is a deeper WhatsApp green, #0B7A55 (5.3:1, passes WCAG AA).

import { WHATSAPP_LOGO_PATH } from "@/lib/whatsapp";

export function WhatsAppButton({ href, label, fullWidth = false }: { href: string; label: string; fullWidth?: boolean }) {
  return (
    <a
      href={href}
      data-contact="whatsapp"
      target="_blank"
      rel="noopener noreferrer"
      className={`${fullWidth ? "flex w-full justify-center" : "inline-flex"} items-center gap-2 rounded-md bg-[#0B7A55] px-5 py-2.5 text-sm font-semibold text-white transition-[transform,box-shadow] hover:-translate-y-px hover:bg-[#086144]`}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 flex-shrink-0" aria-hidden="true">
        <path d={WHATSAPP_LOGO_PATH} />
      </svg>
      {label}
    </a>
  );
}
