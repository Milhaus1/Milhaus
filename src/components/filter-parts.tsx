// src/components/filter-parts.tsx
// The pieces of the filter bar on Cars (2026-12-30), Homes, Buy & Sell and
// Services (2026-12-31, "like Cars"), in one place so they always look and
// work the same.

"use client";

import { useState } from "react";
import type { SearchFilters } from "@/lib/saved-search";

export const filterField =
  "h-12 w-full min-w-0 rounded-xl border bg-white px-3.5 text-base text-ink hover:border-ink/50 focus:border-ink focus:outline-2 focus:outline-ink";

/** A value on or off a list. */
export function toggle(list: string[] | undefined, value: string): string[] {
  return list?.includes(value) ? list.filter((other) => other !== value) : [...(list ?? []), value];
}

/** Changes the address without loading the page again. */
export function writeParams(change: (params: URLSearchParams) => void) {
  const params = new URLSearchParams(window.location.search);
  change(params);
  window.history.replaceState(null, "", `${window.location.pathname}${params.size > 0 ? `?${params}` : ""}`);
}

/** A text field that keeps what's being typed to itself while it has the
 * focus: the address only holds the tidied value ("bmw", not "bmw "). */
export function DraftInput({ value, onValue, ...props }: { value: string; onValue: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      {...props}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onBlur={() => setDraft(null)}
      onChange={(event) => {
        setDraft(event.target.value);
        onValue(event.target.value);
      }}
    />
  );
}

export function CheckRow({ label, count, checked, onChange }: { label: string; count?: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-base text-ink hover:bg-canvas">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-5 w-5 flex-none accent-ink" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="text-ink-soft">{count}</span>}
    </label>
  );
}

/** A list to pick one from; its name is the empty choice. */
export function FilterSelect({ label, value, onValue, choices, className = "" }: { label: string; value: string; onValue: (value: string) => void; choices: [string, string][]; className?: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onValue(event.target.value)}
      className={`${filterField} pl-2.5 pr-2 ${value ? "border-ink font-semibold" : "border-canvas-deep"} ${className}`}
    >
      <option value="">{label}</option>
      {choices.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  );
}

export type PriceStep = { priceMin?: number; priceMax?: number };

/** Quick choices, and two boxes for any other price. */
export function PriceChoice({
  filters,
  steps,
  step,
  words,
  onChange,
}: {
  filters: SearchFilters;
  steps: PriceStep[];
  /** What the arrows in the boxes add. */
  step: number;
  words: { of: (step: PriceStep) => string; priceMin: string; priceMax: string };
  onChange: (change: SearchFilters) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {steps.map(({ priceMin, priceMax }) => {
          const on = filters.priceMin === priceMin && filters.priceMax === priceMax;
          return (
            <button
              key={`${priceMin}-${priceMax}`}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? { priceMin: undefined, priceMax: undefined } : { priceMin, priceMax })}
              className={`min-h-11 rounded-lg border px-1.5 text-[0.95rem] font-semibold ${on ? "border-ink bg-ink text-white" : "border-canvas-deep bg-white text-ink hover:border-ink"}`}
            >
              {words.of({ priceMin, priceMax })}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex gap-2.5">
        {(["priceMin", "priceMax"] as const).map((key) => (
          <label key={key} className="min-w-0 flex-1 font-medium text-ink">
            {words[key]}
            <DraftInput
              type="number"
              inputMode="numeric"
              min={0}
              step={step}
              value={filters[key]?.toString() ?? ""}
              onValue={(value) => onChange({ [key]: value === "" ? undefined : Number(value) })}
              className={`${filterField} mt-1 border-canvas-deep`}
            />
          </label>
        ))}
      </div>
    </>
  );
}

export type FilterChip<Change = SearchFilters> = { label: string; off: Change };

/** Everything that's set, each with a way to take it off again. */
export function FilterChips<Change = SearchFilters>({
  chips,
  words,
  onChange,
}: {
  chips: FilterChip<Change>[];
  words: { chosen: string; remove: (filter: string) => string; clearAll: string };
  /** null: all of them off. */
  onChange: (change: Change | null) => void;
}) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label={words.chosen} className="mt-3.5 flex flex-wrap items-center gap-2">
      {chips.map(({ label, off }) => (
        <li key={label}>
          <button
            type="button"
            onClick={() => onChange(off)}
            aria-label={words.remove(label)}
            className="flex min-h-10 items-center gap-2 rounded-full bg-canvas-deep/60 px-4 text-[0.95rem] font-medium text-ink hover:bg-canvas-deep"
          >
            {label}
            <span aria-hidden="true" className="text-lg leading-none">×</span>
          </button>
        </li>
      ))}
      <li>
        <button type="button" onClick={() => onChange(null)} className="min-h-10 px-2 font-semibold text-brass underline underline-offset-4">
          {words.clearAll}
        </button>
      </li>
    </ul>
  );
}

/** Phones: the rest of the filters behind one button. */
export function MoreFiltersButton({ open, count, label, onClick }: { open: boolean; count: number; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-ink/40 font-semibold text-ink md:hidden"
    >
      {label}
      {count > 0 && <span className="rounded-full bg-ink px-2 text-sm leading-6 text-white">{count}</span>}
    </button>
  );
}

export function SortSelect({ label, value, choices, onValue }: { label: string; value: string; choices: [string, string][]; onValue: (value: string) => void }) {
  return (
    <label className="flex items-center gap-3 text-[0.95rem] font-medium text-ink">
      {label}
      <select
        value={value}
        onChange={(event) => onValue(event.target.value)}
        className="h-11 min-w-0 rounded-full border border-canvas-deep bg-white px-4 pr-2 text-base font-semibold text-ink focus:border-ink focus:outline-2 focus:outline-ink"
      >
        {choices.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
