// src/components/rich-text.tsx
// A seller's text, shown the way they meant it (the owner's side,
// 2026-12-30). Dealers paste one long text with "• Heated seats" lines and
// small headings between them; as plain text that was a wall nobody read.
// Lines that start with a bullet or a ✅ become a list with check marks, a
// short line right above such a list becomes a heading, everything else
// stays a paragraph. Nothing is reworded or left out. A long text folds
// away behind a button (<details>, no client JavaScript).

type Block = { kind: "heading" | "text"; text: string } | { kind: "list"; items: string[] };

const BULLET = /^\s*(?:[•●▪◦*·✅✓✔]|[-–]\s)\s*\uFE0F?\s*/u;

function toBlocks(text: string): Block[] {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const blocks: Block[] = [];
  lines.forEach((line, index) => {
    if (BULLET.test(line)) {
      const last = blocks[blocks.length - 1];
      const item = line.replace(BULLET, "");
      if (last?.kind === "list") last.items.push(item);
      else blocks.push({ kind: "list", items: [item] });
      return;
    }
    const next = lines[index + 1];
    const isHeading = next !== undefined && BULLET.test(next) && line.length <= 60 && !/[.!?,]$/.test(line);
    blocks.push({ kind: isHeading ? "heading" : "text", text: isHeading ? line.replace(/:$/, "") : line });
  });
  return blocks;
}

function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
      {items.map((item, index) => (
        <li key={index} className="flex gap-3 text-base leading-snug text-charcoal">
          <svg viewBox="0 0 20 20" className="mt-[0.15rem] h-[1.15rem] w-[1.15rem] flex-none text-brass" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m4 10.5 4 4 8-9" />
          </svg>
          <span className="min-w-0 [overflow-wrap:anywhere]">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Shows `children`, and `more` once "Show all" is pressed. */
function Folded({ label, more, children }: { label: string; more: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      {children}
      {more && (
        <details className="group mt-2.5">
          <summary className="mt-4 inline-flex min-h-12 cursor-pointer list-none items-center rounded-full border border-ink/40 bg-white px-6 font-semibold text-ink hover:border-ink group-open:hidden [&::-webkit-details-marker]:hidden">
            {label}
          </summary>
          {more}
        </details>
      )}
    </>
  );
}

function Blocks({ blocks, lead }: { blocks: Block[]; lead: boolean }) {
  return (
    <div className="flex flex-col gap-3.5">
      {blocks.map((block, index) =>
        block.kind === "list" ? (
          <CheckList key={index} items={block.items} />
        ) : block.kind === "heading" ? (
          <h3 key={index} className="mt-3 font-display text-[1.05rem] font-bold text-ink first:mt-0">
            {block.text}
          </h3>
        ) : (
          <p
            key={index}
            className={`[overflow-wrap:anywhere] ${lead && index === 0 && block.text.length < 240 ? "text-[1.12rem] font-semibold leading-snug text-ink" : "text-base leading-relaxed text-charcoal"}`}
          >
            {block.text}
          </p>
        ),
      )}
    </div>
  );
}

/** `lead`: the first line is set larger, like the opening of an article. */
export function RichText({ text, moreLabel, lead = false, rows = 14 }: { text: string; moreLabel: string; lead?: boolean; rows?: number }) {
  const blocks = toBlocks(text);
  let used = 0;
  let cut = blocks.length;
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    used += block.kind === "list" ? Math.ceil(block.items.length / 2) : Math.ceil(block.text.length / 85);
    if (used >= rows) {
      cut = index + 1;
      break;
    }
  }
  // Not worth a button for one last line, and never end on a heading.
  if (blocks.length - cut <= 1) cut = blocks.length;
  const rest = blocks.slice(cut);
  return (
    <Folded label={moreLabel} more={rest.length > 0 ? <div className="mt-3.5"><Blocks blocks={rest} lead={false} /></div> : null}>
      <Blocks blocks={blocks.slice(0, cut)} lead={lead} />
    </Folded>
  );
}

/** "• Heated seats", "- Heated seats" and "Heated seats" all become one
 * item; blank lines are dropped. */
export function textItems(text: string | null | undefined): string[] {
  return (text ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[•●▪◦*·✅✓✔-]|\d+[.)]\s)\s*/, "").trim())
    .filter(Boolean);
}

/** The first 14 with a button for the rest ("Show all 47 features"). */
export function LongCheckList({ items, label, shown = 14 }: { items: string[]; label: string; shown?: number }) {
  // Not worth a button for one or two.
  const fold = items.length > shown + 2;
  return (
    <Folded label={label} more={fold ? <CheckList items={items.slice(shown)} /> : null}>
      <CheckList items={fold ? items.slice(0, shown) : items} />
    </Folded>
  );
}
