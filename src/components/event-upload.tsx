// src/components/event-upload.tsx
// The upload page in Admin → Events: copy the text for Claude, choose the
// file(s) it wrote, look at the list, save. Rules: src/lib/event-upload.ts.

"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { checkEvents, saveEvents, type CheckedEvent } from "@/app/admin/events/upload/actions";
import { eventDay, eventTime } from "@/lib/event-times";
import { CLAUDE_INSTRUCTIONS, parseEventFile } from "@/lib/event-upload";
import { EventPicture } from "@/components/event-icon";
import { EVENT_CATEGORY_ADMIN_LABELS, EVENT_COLORS } from "@/lib/events";

const card = "rounded-2xl border border-canvas-deep bg-paper p-5 sm:p-7";
const primary = "min-h-12 rounded-full bg-brass px-7 font-semibold text-paper hover:bg-brass-deep disabled:opacity-50";
const secondary = "inline-flex min-h-12 cursor-pointer items-center rounded-full border border-ink/40 bg-white px-6 font-semibold text-ink hover:border-ink";
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const showDay = (moment: string) => dayFormat.format(new Date(`${eventDay(moment)}T00:00:00Z`));

export function EventUpload() {
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState("");
  const [items, setItems] = useState<unknown[]>([]);
  const [checked, setChecked] = useState<CheckedEvent[] | null>(null);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [online, setOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, start] = useTransition();

  function look(texts: { name: string; text: string }[]) {
    setError(null);
    setSaved(null);
    setChecked(null);
    const found: unknown[] = [];
    for (const { name, text } of texts) {
      const list = parseEventFile(text);
      if (!list) return setError(`${name} can't be read. Ask Claude for the file again, "only the JSON, no other text".`);
      found.push(...list);
    }
    start(async () => {
      try {
        const result = await checkEvents(found);
        if ("error" in result) return setError(result.error);
        setItems(found);
        setChecked(result.events);
        setTicked(new Set(result.events.flatMap((event, index) => (event.status === "new" ? [index] : []))));
      } catch {
        setError("That didn't work. Please try again.");
      }
    });
  }

  function save() {
    setError(null);
    start(async () => {
      try {
        const result = await saveEvents(items.filter((_, index) => ticked.has(index)), online);
        if ("error" in result) return setError(result.error);
        setSaved(result.saved);
        setChecked(null);
        setPasted("");
      } catch {
        setError("That didn't work. Please try again.");
      }
    });
  }

  const count = (status: CheckedEvent["status"]) => checked?.filter((event) => event.status === status).length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <section className={card}>
        <h2 className="font-display text-xl font-bold text-ink">1. Ask Claude</h2>
        <p className="mt-1 text-ink-soft">Copy this text into a new chat, in any Claude account. Claude searches and gives you a file.</p>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(CLAUDE_INSTRUCTIONS);
              setCopied(true);
            } catch {
              setError("Copying didn't work. Open the text below and copy it by hand.");
            }
          }}
          className={`${secondary} mt-4`}
        >
          {copied ? "✓ Copied" : "Copy the text for Claude"}
        </button>
        <details className="mt-3">
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-brass">Read the text</summary>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-white p-4 font-body text-[0.95rem] text-ink">{CLAUDE_INSTRUCTIONS}</pre>
        </details>
      </section>

      <section className={card}>
        <h2 className="font-display text-xl font-bold text-ink">2. Choose the file</h2>
        <p className="mt-1 text-ink-soft">You can choose several at once, for example from different accounts. Nothing is saved yet.</p>
        <label className={`${secondary} mt-4 focus-within:outline-2 focus-within:outline-ink`}>
          {busy && !checked ? "Checking…" : "Choose files"}
          <input
            type="file"
            multiple
            accept=".json,.txt,application/json,text/plain"
            className="sr-only"
            disabled={busy}
            onChange={async (event) => {
              const input = event.target;
              const files = [...(input.files ?? [])];
              const texts = await Promise.all(files.map(async (file) => ({ name: file.name, text: await file.text() })));
              // So the same file can be chosen again after a fix.
              input.value = "";
              if (texts.length > 0) look(texts);
            }}
          />
        </label>
        <details className="mt-3">
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-brass">Or paste Claude&apos;s answer</summary>
          <textarea
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            rows={6}
            aria-label="Claude's answer"
            className="w-full rounded-xl border border-canvas-deep bg-white p-3 text-base text-ink"
          />
          <button type="button" disabled={busy || !pasted.trim()} onClick={() => look([{ name: "The text", text: pasted }])} className={`${secondary} mt-2 disabled:opacity-50`}>
            Check
          </button>
        </details>
      </section>

      <div aria-live="polite">
        {error && <p className="rounded-xl bg-rust/10 px-5 py-4 font-medium text-rust">{error}</p>}
        {saved !== null && (
          <p className="rounded-xl bg-olive/10 px-5 py-4 font-medium text-olive-deep">
            {saved} {saved === 1 ? "event" : "events"} saved.{" "}
            <Link href={online ? "/events" : "/admin/events"} className="font-semibold underline">
              {online ? "See the Events page" : "Look at them and approve"}
            </Link>
          </p>
        )}
      </div>

      {checked && (
        <section className={card}>
          <h2 className="font-display text-xl font-bold text-ink">3. Look and save</h2>
          <p className="mt-1 text-ink-soft">
            {[
              `${count("new")} new`,
              count("similar") && `${count("similar")} maybe already there`,
              count("same") && `${count("same")} already on the site`,
              count("problem") && `${count("problem")} with a problem`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <ul className="mt-4 divide-y divide-canvas-deep">
            {checked.map((event, index) => {
              if (event.status === "problem")
                return (
                  <li key={index} className="py-3 text-ink-soft">
                    <span className="font-semibold text-ink">{event.title}</span>
                    <span className="block text-rust">Left out: {event.problem}</span>
                  </li>
                );
              const { row } = event;
              const ends = row.ends_at && eventDay(row.ends_at) !== eventDay(row.starts_at) ? ` ${row.repeats_weekly ? "and every week until" : "to"} ${showDay(row.ends_at)}` : "";
              return (
                <li key={index} className={`flex items-start gap-3 py-3 ${event.status === "same" ? "opacity-60" : ""}`}>
                  <input
                    type="checkbox"
                    id={`event-${index}`}
                    checked={ticked.has(index)}
                    disabled={event.status === "same"}
                    onChange={() => {
                      const next = new Set(ticked);
                      if (!next.delete(index)) next.add(index);
                      setTicked(next);
                    }}
                    className="mt-1 h-5 w-5 flex-none accent-ink"
                  />
                  <EventPicture event={row} className="hidden h-[72px] w-24 border-3 sm:flex" iconClassName="h-9 w-9" />
                  <div className="min-w-0">
                    <label htmlFor={`event-${index}`} className="font-semibold text-ink [overflow-wrap:anywhere]">
                      {row.title}
                    </label>
                    {row.title_german && <p lang="de" className="text-sm text-ink-soft">{row.title_german}</p>}
                    <p className="text-ink-soft">
                      <span className="font-semibold" style={{ color: EVENT_COLORS[row.category] }}>
                        {EVENT_CATEGORY_ADMIN_LABELS[row.category].replace(/ \(.*/, "")}
                      </span>
                      {" · "}
                      {showDay(row.starts_at)}
                      {ends}
                      {row.time_known && `, ${eventTime(row.starts_at)}`}
                      {" · "}
                      {[row.venue, row.city].filter(Boolean).join(", ")}
                      {row.base && ` · near ${row.base}`}
                    </p>
                    {row.organizer_url && (
                      <a href={row.organizer_url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-brass underline">
                        {row.organizer_url}
                      </a>
                    )}
                    {event.status === "same" && <p className="font-semibold text-ink">Already on the site, or twice in the file</p>}
                    {event.status === "similar" && <p className="font-semibold text-rust">Maybe the same as “{event.like}”. Tick it if it isn&apos;t.</p>}
                  </div>
                </li>
              );
            })}
          </ul>

          <fieldset className="mt-5 flex flex-col gap-1 border-t border-canvas-deep pt-5">
            <legend className="sr-only">What happens with them</legend>
            <label className="flex min-h-11 items-center gap-3 text-ink">
              <input type="radio" name="online" checked={!online} onChange={() => setOnline(false)} className="h-5 w-5 accent-ink" />
              Save them for my OK (I approve them in Admin → Events)
            </label>
            <label className="flex min-h-11 items-center gap-3 text-ink">
              <input type="radio" name="online" checked={online} onChange={() => setOnline(true)} className="h-5 w-5 accent-ink" />
              Put them online now
            </label>
          </fieldset>
          <button type="button" onClick={save} disabled={busy || ticked.size === 0} className={`${primary} mt-4`}>
            {busy ? "Saving…" : `Save ${ticked.size} ${ticked.size === 1 ? "event" : "events"}`}
          </button>
        </section>
      )}
    </div>
  );
}
