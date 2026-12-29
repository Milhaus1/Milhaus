// src/components/keep-form.tsx
// A form that keeps what was typed when something's wrong, shows the
// message on the page (no pop-up) and says it's busy while saving. A plain
// <form action> empties its fields after every attempt.

"use client";

import { startTransition, useActionState, type ReactNode } from "react";

export type FormResult = { error?: string; done?: boolean } | null;

export function KeepForm({
  action,
  children,
  submitLabel,
  busyLabel,
  success,
  className = "flex flex-col gap-5",
}: {
  action: (previous: FormResult, formData: FormData) => Promise<FormResult>;
  children: ReactNode;
  submitLabel: string;
  busyLabel: string;
  /** Shown instead of the form once it went through. */
  success?: ReactNode;
  className?: string;
}) {
  const [result, submit, pending] = useActionState<FormResult, FormData>(action, null);
  if (result?.done && success) return <div role="status">{success}</div>;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => submit(formData));
      }}
      className={className}
    >
      {children}
      {result?.error && !pending && (
        <p role="alert" className="rounded-md bg-rust/10 px-4 py-3 text-rust">
          {result.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-1 inline-flex min-h-12 w-fit items-center rounded-full bg-brass px-7 font-semibold text-paper transition-colors hover:bg-brass-deep disabled:opacity-60"
      >
        {pending ? busyLabel : submitLabel}
      </button>
    </form>
  );
}
