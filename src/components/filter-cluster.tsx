// src/components/filter-cluster.tsx
// One labeled dropdown button in the unified top filter bar (Base,
// Category Specifics, Price, Features/Badges — per the Unified Category
// UX spec). Deliberately simple: it just shows `children` in an anchored
// popover and reports open/closed. The filter bar itself owns all the
// pending-vs-applied state; this component has no opinion on what kind
// of controls live inside (checkboxes, a price range, anything).
//
// The panel opens under its button, nudged left if it would run off the
// right edge of the screen — on a phone, a button on the right half of
// the bar pushed the 300px panel off-screen (found 2026-11-25 when the
// distance choice made the Events "Where" panel wider).

"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function FilterCluster({
  label,
  icon,
  badge,
  field = false,
  children,
}: {
  label: string;
  icon?: string;
  badge?: number;
  /** Looks like the lists beside it and fills its place (the Cars page,
   * 2026-12-30), instead of a small button. */
  field?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Before the panel is painted: if its right edge is past the screen's
  // (less a 16px gutter), shift it left by the difference.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    panel.style.transform = "";
    const overflow = panel.getBoundingClientRect().right - (document.documentElement.clientWidth - 16);
    if (overflow > 0) panel.style.transform = `translateX(-${overflow}px)`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    }
    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeydown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeydown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={field ? "relative min-w-0" : "relative inline-block"}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={
          field
            ? `flex h-12 w-full items-center gap-2 rounded-xl border bg-white pl-3.5 pr-3 text-left text-base text-ink hover:border-ink/50 focus-visible:outline-2 focus-visible:outline-ink ${badge ? "border-ink font-semibold" : "border-canvas-deep"}`
            : "flex items-center gap-1.5 whitespace-nowrap rounded-md border border-canvas-deep bg-paper px-3.5 py-2.5 text-sm font-medium text-ink-soft transition-colors hover:border-olive/50 hover:text-ink"
        }
      >
        {icon && <span aria-hidden="true">{icon}</span>}
        {field ? <span className="min-w-0 flex-1 truncate">{label}</span> : label}
        {badge && !field ? <span className="font-mono text-[0.72rem] text-brass-deep">({badge})</span> : null}
        {field ? (
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 flex-none" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="m3 6 5 5 5-5" />
          </svg>
        ) : (
          <span aria-hidden="true" className="text-[0.65rem] text-ink-soft/60">▼</span>
        )}
      </button>

      {open && (
        <div ref={panelRef} className="absolute left-0 top-full z-30 mt-2 w-[min(90vw,300px)] max-h-[70vh] overflow-y-auto rounded-md border border-canvas-deep bg-paper p-4 shadow-[0_14px_34px_rgba(27,42,58,0.18)]">
          {children}
        </div>
      )}
    </div>
  );
}
