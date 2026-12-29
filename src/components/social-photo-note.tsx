// src/components/social-photo-note.tsx
// The note next to the photos on every posting form (the owner's side,
// 2026-12-29): Milhaus may show the ad on its own Instagram and Facebook,
// unless the box is ticked. It has to be seen before posting, or the
// permission in the Terms (12.3) might not count, so don't fold it away or
// shrink it. A lawyer still has to check the wording.

"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function SocialPhotoNote({
  defaultDeclined = false,
  declined,
  onChange,
  disabled,
}: {
  defaultDeclined?: boolean;
  /** Set together with onChange where the page keeps the answer itself. */
  declined?: boolean;
  onChange?: (declined: boolean) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("SocialPhotoNote");
  return (
    <div className="rounded-md border border-canvas-deep bg-canvas/40 p-4 text-charcoal">
      <p className="mb-3">
        {t.rich("note", {
          terms: (chunks) => (
            <Link href="/terms#section-12" target="_blank" className="font-semibold text-brass underline underline-offset-2">
              {chunks}
            </Link>
          ),
        })}
      </p>
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold text-ink">
        <input
          type="checkbox"
          name="noSocialMedia"
          disabled={disabled}
          {...(onChange ? { checked: declined, onChange: (event) => onChange(event.target.checked) } : { defaultChecked: defaultDeclined })}
          className="h-5 w-5 flex-none"
        />
        {t("decline")}
      </label>
    </div>
  );
}
