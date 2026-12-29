// src/components/my-base-picker.tsx
// "Near my base first: [All bases]" on the homepage and above the Homes,
// Cars and Buy & Sell lists. See src/lib/my-base.ts.

"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { setMyBase } from "@/app/actions/my-base";
import { BASE_NAMES } from "@/lib/bases";

export function MyBasePicker({ base, className = "" }: { base: string | null; className?: string }) {
  const t = useTranslations("MyBase");
  const [saving, startSaving] = useTransition();

  return (
    <label className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.95rem] font-medium text-ink ${className}`}>
      {t("label")}
      <select
        // Not controlled: keeps showing the new choice while it's saved.
        key={base ?? ""}
        defaultValue={base ?? ""}
        onChange={(event) => {
          const next = event.target.value;
          startSaving(() => setMyBase(next));
        }}
        aria-busy={saving}
        className="h-11 rounded-full border border-canvas-deep bg-paper pl-4 pr-2 font-semibold text-ink focus:border-ink focus:outline-none"
      >
        <option value="">{t("all")}</option>
        {BASE_NAMES.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
