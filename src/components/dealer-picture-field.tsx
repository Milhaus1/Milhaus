// src/components/dealer-picture-field.tsx
// Logo and banner in Admin → Dealers, with a preview (the banner is the
// owner's side's ask, 2026-12-30: there was only a field for the logo).
//
// A chosen picture is made smaller in the browser before it's sent: both go
// up with the rest of the form, which may be 4 MB in all (next.config.ts),
// and photos straight from a phone or camera are often larger than that.

"use client";

import { useEffect, useRef, useState } from "react";

const KINDS = {
  // PNG keeps a logo's see-through background.
  logo: { maxWidth: 600, maxHeight: 600, type: "image/png", ext: "png", preview: "h-24 w-24 object-contain" },
  banner: { maxWidth: 2000, maxHeight: 1200, type: "image/jpeg", ext: "jpg", preview: "aspect-[5/1] w-full object-cover" },
};

async function shrink(file: File, kind: keyof typeof KINDS): Promise<File> {
  const { maxWidth, maxHeight, type, ext } = KINDS[kind];
  const image = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  if (type === "image/jpeg") {
    // JPEG has no see-through parts; without this they'd turn black.
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.88));
  if (!blob) throw new Error("The picture couldn't be converted.");
  return new File([blob], `${kind}.${ext}`, { type });
}

export function DealerPictureField({
  kind,
  name,
  label,
  hint,
  current,
}: {
  kind: keyof typeof KINDS;
  name: string;
  label: string;
  hint: string;
  current?: string | null;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);
  const shown = preview ?? current;

  // React empties the form once it's been sent, so the "new picture" note
  // has to go as well: after a save it's online, after a mistake elsewhere
  // in the form it has to be chosen again.
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = inputRef.current?.form;
    const forget = () => setPreview(null);
    form?.addEventListener("reset", forget);
    return () => form?.removeEventListener("reset", forget);
  }, []);

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setProblem(false);
    if (!file) return;
    try {
      const small = await shrink(file, kind);
      // Something else was picked while this one was being made smaller.
      if (input.files?.[0] !== file) return;
      const files = new DataTransfer();
      files.items.add(small);
      input.files = files.files;
      setPreview(URL.createObjectURL(small));
    } catch {
      input.value = "";
      setProblem(true);
    }
  }

  return (
    <div className={kind === "banner" ? "sm:col-span-2" : undefined}>
      <label htmlFor={name} className="mb-1 block text-sm font-semibold text-ink">
        {label}
      </label>
      {shown && (
        // eslint-disable-next-line @next/next/no-img-element -- may be a file on the admin's own computer
        <img src={shown} alt={`${label}: preview`} className={`mb-2 rounded-xl border border-canvas-deep bg-white ${KINDS[kind].preview}`} />
      )}
      {preview && <p className="mb-2 text-sm font-semibold text-olive-deep">New picture. It goes online when you save.</p>}
      <input
        ref={inputRef}
        id={name}
        name={name}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => choose(event.currentTarget)}
        className="w-full text-sm text-ink-soft file:mr-3 file:rounded-md file:border file:border-canvas-deep file:bg-paper file:px-4 file:py-2 file:text-sm file:font-semibold file:text-ink-soft"
      />
      {problem && (
        <p role="alert" className="mt-1 text-sm font-semibold text-rust">
          This picture can&apos;t be opened. Please choose a JPG, PNG or WebP file.
        </p>
      )}
      <p className="mt-1 text-sm text-ink-soft">{hint}</p>
      {kind === "banner" && current && (
        <label className="mt-2 flex items-center gap-2.5 text-sm text-charcoal">
          <input type="checkbox" name="removeBanner" className="h-4 w-4" />
          Remove the banner
        </label>
      )}
    </div>
  );
}
