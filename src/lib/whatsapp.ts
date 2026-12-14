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
