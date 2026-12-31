// src/components/type-tiles.tsx
// The row of navy tiles to pick a type with: cream pictogram, name, and an
// edge in the type's color, which fills the tile once it's picked. The Cars
// page had it first (2026-12-30); shared with Buy & Sell and Services since
// 2026-12-31 (the owner's side: "look alike").

export type TypeTile = {
  key: string;
  label: string;
  color: string;
  /** Shown in the corner; never a 0 (the owner's side, 2026-12-31). */
  count: number;
  on: boolean;
  /** Gets the tile's color, for parts cut out of the pictogram. */
  icon: (background: string) => React.ReactNode;
};

export function TypeTiles({ label, tiles, onPick }: { label: string; tiles: TypeTile[]; onPick: (key: string) => void }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-5 mb-5 flex gap-3 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:px-1 [&::-webkit-scrollbar]:hidden"
    >
      {tiles.map(({ key, label: name, color, count, on, icon }) => {
        const background = on ? color : "var(--ink)";
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(key)}
            className="relative flex w-36 flex-none flex-col items-center gap-2.5 overflow-hidden rounded-2xl px-2 pb-5 pt-5 text-[#F3EAD3] transition duration-200 [&:hover]:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink lg:w-auto lg:min-w-[7.6rem] lg:max-w-60 lg:flex-1"
            style={{ background }}
          >
            {icon(background)}
            <span className="flex flex-1 items-center text-center text-[0.95rem] font-semibold leading-tight">{name}</span>
            {on && <span aria-hidden="true" className="absolute left-3 top-1.5 text-base font-bold">✓</span>}
            {count > 0 && <span className="absolute right-2.5 top-1.5 text-[0.82rem] font-semibold opacity-80">{count}</span>}
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[7px]" style={{ background: color }} />
          </button>
        );
      })}
    </div>
  );
}
