// src/components/dealer-form.tsx
// A dealer's profile in Admin → Dealers (2026-12-28): the fields shared by
// "Add dealer" and the dealer's own page, and the "Add dealer" form.
// English only, like all of Admin.

"use client";

import { useActionState } from "react";
import { createDealer, type DealerFormState } from "@/app/admin/dealers/actions";
import { adminButtonClass, adminInputClass } from "@/components/dealer-form-styles";
import { DealerPictureField } from "@/components/dealer-picture-field";

const labelClass = "mb-1 block text-sm font-semibold text-ink";

export function DealerFields({ values }: { values: Record<string, string | null | undefined> }) {
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => (
    <div>
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <input id={name} name={name} defaultValue={values[name] ?? ""} className={adminInputClass} {...props} />
      {hint && <p className="mt-1 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {field("name", "Dealer name", { required: true })}
      {field("email", "Email", { type: "email", required: true }, "Enquiries go here.")}
      {field("phone", "Phone (optional)", { type: "tel", placeholder: "+49 …" })}
      {field("whatsapp", "WhatsApp (optional)", { type: "tel", placeholder: "+49 …" }, "Only if it isn't the phone number. A mobile phone number gets a WhatsApp button by itself.")}
      {field("website", "Website (optional)", { placeholder: "www.dealer.de" })}
      <DealerPictureField
        kind="logo"
        name="picture"
        label="Logo or photo (optional)"
        hint="Shown in a square with rounded corners, like the businesses under Services. JPG, PNG or WebP."
        current={values.photoUrl}
      />
      <DealerPictureField
        kind="banner"
        name="banner"
        label="Banner (optional)"
        hint="The wide picture at the top of the dealer's page. Best size: 2000 × 400 pixels. Keep text and logos in the middle, because phones show only the middle half and the logo covers the bottom left. JPG, PNG or WebP."
        current={values.bannerUrl}
      />
      <div className="sm:col-span-2">
        <label htmlFor="bio" className={labelClass}>
          About the dealer (optional)
        </label>
        <textarea id="bio" name="bio" rows={3} defaultValue={values.bio ?? ""} className={adminInputClass} />
      </div>
    </div>
  );
}

export function NewDealerForm() {
  const [state, action, pending] = useActionState<DealerFormState, FormData>(createDealer, { error: null, values: {} });
  return (
    // The key puts the typed values back after a problem (see DealerFormState).
    <form action={action} key={JSON.stringify(state.values)} className="flex flex-col gap-5 rounded-md border border-canvas-deep bg-paper p-6">
      <DealerFields values={state.values} />
      <fieldset className="rounded-md border border-canvas-deep bg-canvas/40 p-4">
        <legend className="px-1 text-sm font-semibold text-ink">The dealer&apos;s permission</legend>
        <label className="flex items-start gap-2.5 text-sm text-charcoal">
          <input type="checkbox" name="permission" defaultChecked={state.values.permission === "on"} className="mt-1 h-4 w-4" />
          The dealer agreed in writing that Milhaus may publish their cars, photos, logo and contact details.
        </label>
        <label htmlFor="permissionNote" className="mt-3 mb-1 block text-sm font-semibold text-ink">
          Where is it saved?
        </label>
        <input
          id="permissionNote"
          name="permissionNote"
          defaultValue={state.values.permissionNote ?? ""}
          placeholder="e.g. Email from Michelle, 28 Dec 2026"
          className={adminInputClass}
        />
        {/* Asked apart from the rest: publishing the ads doesn't include
            advertising with them (Terms 12.3). */}
        <label htmlFor="socialNote" className="mt-3 mb-1 block text-sm font-semibold text-ink">
          Did they also agree in writing to photos on Milhaus&apos;s Instagram and Facebook? Where is that saved?
        </label>
        <input
          id="socialNote"
          name="socialNote"
          defaultValue={state.values.socialNote ?? ""}
          placeholder="Leave empty if they haven't"
          className={adminInputClass}
        />
      </fieldset>
      <label className="flex items-start gap-2.5 text-sm text-charcoal">
        <input type="checkbox" name="useExisting" defaultChecked={state.values.useExisting === "on"} className="mt-1 h-4 w-4" />
        <span>
          Use their existing account, if this email already has one. Its profile is replaced with what you entered here.
        </span>
      </label>
      {state.error && (
        <p role="alert" className="rounded-md border border-rust/40 bg-rust/10 p-3 text-sm font-semibold text-rust">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${adminButtonClass} self-start`}>
        {pending ? "Saving…" : "Add dealer"}
      </button>
    </form>
  );
}
