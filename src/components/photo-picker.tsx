// src/components/photo-picker.tsx
// The photos of an ad in the post and edit forms: add, remove, and tap the
// one that should be the main picture (the owner's side, 2026-12-30; until
// then it was simply the first file chosen and couldn't be changed). The
// main picture is saved first in `listings.photos`: every card, page and
// share preview shows the first one, so nothing else needs to know.
//
// Photos stay where they are when one is made the main picture: moving it
// to the front would pull it away from under the finger on a phone.

"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

export type PickedPhoto = {
  /** The photo's address, or a preview of a file not uploaded yet. */
  src: string;
  file?: File;
  removed?: boolean;
};

export type PhotoSelection = { photos: PickedPhoto[]; mainSrc: string | null };

export function mainPhotoOf({ photos, mainSrc }: PhotoSelection): PickedPhoto | undefined {
  const kept = photos.filter((photo) => !photo.removed);
  return kept.find((photo) => photo.src === mainSrc) ?? kept[0];
}

/** What gets saved: the kept photos, main picture first. */
export function photosToSave(selection: PhotoSelection): PickedPhoto[] {
  const main = mainPhotoOf(selection);
  return main ? [main, ...selection.photos.filter((photo) => !photo.removed && photo !== main)] : [];
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

export function PhotoPicker({
  selection,
  onChange,
  disabled,
}: {
  selection: PhotoSelection;
  onChange: (next: PhotoSelection) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("PhotoPicker");
  const previews = useRef<string[]>([]);
  useEffect(() => {
    const created = previews.current;
    return () => created.forEach((src) => URL.revokeObjectURL(src));
  }, []);

  const { photos } = selection;
  const main = mainPhotoOf(selection);

  function addFiles(files: File[]) {
    const known = photos.flatMap((photo) => (photo.file && !photo.removed ? [photo.file] : []));
    const added = files
      .filter((file) => file.size > 0 && !known.some((other) => sameFile(file, other)))
      .map((file) => {
        const src = URL.createObjectURL(file);
        previews.current.push(src);
        return { src, file };
      });
    onChange({ ...selection, photos: [...photos, ...added] });
  }

  function setRemoved(target: PickedPhoto, removed: boolean) {
    onChange({ ...selection, photos: photos.map((photo) => (photo === target ? { ...photo, removed } : photo)) });
  }

  return (
    <div className="flex flex-col gap-4">
      {photos.length > 0 && (
        <>
          <p className="text-sm leading-snug text-ink-soft">{t("hint")}</p>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((photo, index) => {
              const isMain = photo === main;
              return (
                <li key={photo.src} className={`overflow-hidden rounded-lg border bg-white ${isMain ? "border-ink ring-2 ring-ink" : "border-canvas-deep"}`}>
                  <button
                    type="button"
                    disabled={disabled || photo.removed}
                    aria-pressed={isMain}
                    onClick={() => onChange({ ...selection, mainSrc: photo.src })}
                    className="group block w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- previews of files on the visitor's own device */}
                    <img
                      src={photo.src}
                      alt={t("photo", { number: index + 1 })}
                      className={`aspect-[4/3] w-full bg-canvas-deep object-cover ${photo.removed ? "opacity-30 grayscale" : ""}`}
                    />
                    <span
                      className={`flex min-h-11 items-center justify-center px-2 text-center text-sm font-semibold leading-tight ${
                        isMain ? "bg-ink text-white" : photo.removed ? "text-ink-soft/60" : "text-ink group-hover:bg-canvas"
                      }`}
                    >
                      {isMain ? `✓ ${t("main")}` : photo.removed ? t("removed") : t("makeMain")}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={t(photo.removed ? "undoNumber" : "removeNumber", { number: index + 1 })}
                    onClick={() => setRemoved(photo, !photo.removed)}
                    className="min-h-11 w-full border-t border-canvas-deep px-2 text-sm text-ink-soft hover:text-rust"
                  >
                    {photo.removed ? t("undo") : t("remove")}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <label
        className={`flex min-h-12 items-center justify-center rounded-lg border border-dashed border-ink-soft/50 bg-white px-4 text-center font-semibold text-ink focus-within:outline-2 focus-within:outline-ink ${
          disabled ? "opacity-60" : "cursor-pointer hover:border-ink"
        }`}
      >
        + {photos.length > 0 ? t("addMore") : t("add")}
        <input
          id="photos"
          type="file"
          accept="image/*"
          multiple
          disabled={disabled}
          className="sr-only"
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])]);
            // So the same file can be chosen again after removing it.
            event.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
