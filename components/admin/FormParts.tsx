"use client";

import { useEffect, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * The create/edit sheet: a dialog over an ink scrim with a sticky header
 * (title + close) and a sticky footer (submit + cancel). Escape closes it;
 * a click on the scrim does not, so a stray click never loses a draft. The
 * page underneath stops scrolling while it is open.
 */
export function FormModal({
  id,
  title,
  onClose,
  onSubmit,
  footer,
  error,
  wide = false,
  children,
}: {
  id: string;
  title: string;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  footer: ReactNode;
  /** Why the whole save failed; shown by the buttons, always in view. */
  error?: string | null;
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] overflow-y-auto bg-[#05071a]/60 sm:px-4 sm:py-10"
      data-lenis-prevent=""
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onSubmit={onSubmit}
        className={`bg-surface text-text mx-auto flex min-h-full w-full flex-col shadow-[0_40px_90px_-40px_rgba(5,7,26,0.8)] sm:min-h-0 sm:rounded-[28px] ${
          wide ? "sm:max-w-3xl" : "sm:max-w-2xl"
        }`}
      >
        <div className="bg-surface border-line sticky top-0 z-20 flex items-center justify-between gap-4 border-b px-5 py-4 sm:rounded-t-[28px] sm:px-8 sm:py-5">
          <h2
            id={`${id}-title`}
            className="text-[clamp(1.375rem,2.4vw,1.75rem)]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="icon-btn"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
          {children}
        </div>

        <div className="bg-surface border-line sticky bottom-0 z-20 border-t px-5 py-4 sm:rounded-b-[28px] sm:px-8">
          {error ? (
            <p className="field-error mt-0 mb-3" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {footer}
          </div>
        </div>
      </form>
    </div>
  );
}

/** A labelled control with its validation messages under it. */
export function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string[];
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="field-label">
        {label}
      </label>
      {children}
      {error?.map((message, i) => (
        <p key={i} className="field-error" role="alert">
          {message}
        </p>
      ))}
    </div>
  );
}

/** A real checkbox drawn as a switch; the whole row is its label. */
export function SwitchField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="border-border hover:border-border-strong flex min-h-12 flex-1 cursor-pointer items-center justify-between gap-4 rounded-[14px] border px-4 py-2.5 transition-colors select-none">
      <span className="text-sm font-semibold">{label}</span>
      <input
        type="checkbox"
        className="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

/** The small round ✕ on a tag or a preview. */
export function RemoveButton({
  label,
  onClick,
  className = "",
}: {
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`text-text-muted hover:bg-signal-soft hover:text-secondary grid h-6 w-6 flex-none place-items-center rounded-full transition-colors ${className}`}
    >
      <X aria-hidden="true" className="h-3.5 w-3.5" />
    </button>
  );
}
