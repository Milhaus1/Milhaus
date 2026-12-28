// src/lib/whatsapp.ts
// Turns a typed phone number into a WhatsApp chat link (wa.me), for the
// "Message on WhatsApp" button on homes (Charlie's email, 2026-12-14).
// wa.me needs the full international number in digits only, so a German
// number typed the local way ("0151 2345678") gets Germany's 49 in place
// of the leading 0, and "0049…" loses the 00.

export function whatsappLink(typed: string | null | undefined, message?: string): string | null {
  if (!typed) return null;
  let digits = typed.replace(/[^0-9]/g, "");
  if (!typed.trim().startsWith("+")) {
    if (digits.startsWith("00")) digits = digits.slice(2);
    else if (digits.startsWith("0")) digits = `49${digits.slice(1)}`;
  }
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

/** The WhatsApp logo (24×24 path), for the round icon on business tiles
 * and the green "Message on WhatsApp" button. Kept here, not in a
 * "use client" component file, so server pages can use it too. */
export const WHATSAPP_LOGO_PATH =
  "M12.04 2c-5.5 0-9.96 4.46-9.96 9.96 0 1.76.46 3.45 1.33 4.95L2 22l5.2-1.36a9.9 9.9 0 004.84 1.23h.01c5.5 0 9.96-4.46 9.96-9.96S17.54 2 12.04 2zm0 18.2a8.2 8.2 0 01-4.19-1.15l-.3-.18-3.09.81.83-3.01-.2-.31a8.23 8.23 0 11 7.95 3.84zm4.52-6.16c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.17.25-.64.8-.78.96-.14.17-.29.18-.54.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.7-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.42h-.48c-.17 0-.43.06-.66.31-.23.25-.86.84-.86 2.05 0 1.2.88 2.37 1 2.53.12.17 1.74 2.65 4.21 3.72.59.25 1.05.4 1.41.52.59.19 1.13.16 1.55.1.47-.07 1.46-.6 1.67-1.17.2-.58.2-1.08.14-1.18-.06-.1-.23-.16-.48-.28z";

/** WhatsApp link for a poster's profile phone (Terry, 2026-12-14: the
 * number in the "Posted by" box needs the green WhatsApp button too).
 * Unlike a home's own WhatsApp number, a profile phone may be a German
 * landline, which can't have WhatsApp — so numbers that are German but
 * not mobile (mobiles start 015, 016 or 017) get no button, only the
 * phone link. Numbers from other countries (e.g. a US cell) get one. */
export function profileWhatsappLink(
  phone: string | null | undefined,
  message?: string,
  /** A number entered as WhatsApp wins, and may be a landline (WhatsApp Business). */
  whatsapp?: string | null,
): string | null {
  const own = whatsappLink(whatsapp, message);
  if (own) return own;
  const link = whatsappLink(phone, message);
  if (!link) return null;
  const digits = link.slice("https://wa.me/".length).split("?")[0];
  if (digits.startsWith("49") && !/^49(15|16|17)/.test(digits)) return null;
  return link;
}
