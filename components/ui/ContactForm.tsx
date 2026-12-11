"use client";

import { useActionState, useEffect } from "react";
import { sendContactEmail } from "@/actions/contact";
import { useFormStatus } from "react-dom";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import { SendHorizontal, Loader2 } from "lucide-react";

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      id="contact-submit"
      className="cta group w-full disabled:cursor-not-allowed disabled:opacity-70"
    >
      <span className="cta-blob" aria-hidden="true">
        {pending ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <SendHorizontal className="h-5 w-5" />
        )}
      </span>
      <span className="cta-pill flex-1 justify-center">
        {pending ? "Sending..." : "Send Message"}
      </span>
    </button>
  );
}

export default function ContactForm() {
  const [state, formAction] = useActionState(sendContactEmail, {
    success: false,
    error: null,
  });

  useEffect(() => {
    if (state?.success) {
      trackUserAction(AnalyticsEvents.CONTACT_FORM_SUBMIT);
    } else if (state?.error) {
      trackUserAction(AnalyticsEvents.CONTACT_FORM_ERROR, {
        error_message: state.error,
      });
    }
  }, [state]);

  return (
    <form action={formAction} className="space-y-4 text-left">
      {state?.success && (
        <div
          className="border-accent-green text-text mb-4 rounded-[12px] border p-4 text-sm"
          role="alert"
        >
          <span className="font-extrabold">Success!</span> Your message has been
          sent successfully.
        </div>
      )}
      {state?.error && (
        <div
          className="text-text mb-4 rounded-[12px] border border-[#c53030] p-4 text-sm"
          role="alert"
        >
          <span className="font-extrabold">Error!</span> {state.error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="relative">
          <input
            type="text"
            id="contact-name"
            name="name"
            autoComplete="name"
            placeholder="Your name"
            className="glass-input peer pt-6 pb-2 placeholder-transparent"
            required
          />
          <label
            htmlFor="contact-name"
            className="text-text-muted peer-focus:text-primary pointer-events-none absolute top-2 left-4 text-xs font-bold tracking-wider uppercase transition-all peer-placeholder-shown:top-4 peer-placeholder-shown:text-sm peer-placeholder-shown:normal-case peer-focus:top-2 peer-focus:text-xs peer-focus:font-bold peer-focus:uppercase"
          >
            Name
          </label>
        </div>
        <div className="relative">
          <input
            type="email"
            id="contact-email-input"
            name="email"
            autoComplete="email"
            placeholder="your@email.com"
            className="glass-input peer pt-6 pb-2 placeholder-transparent"
            required
          />
          <label
            htmlFor="contact-email-input"
            className="text-text-muted peer-focus:text-primary pointer-events-none absolute top-2 left-4 text-xs font-bold tracking-wider uppercase transition-all peer-placeholder-shown:top-4 peer-placeholder-shown:text-sm peer-placeholder-shown:normal-case peer-focus:top-2 peer-focus:text-xs peer-focus:font-bold peer-focus:uppercase"
          >
            Email
          </label>
        </div>
      </div>
      <div className="relative">
        <textarea
          id="contact-message"
          name="message"
          placeholder="Send me a <hello /> or a dad joke. I'm all ears! 💻✨"
          className="glass-textarea peer pt-6 pb-2 placeholder-transparent"
          rows={5}
          required
        />
        <label
          htmlFor="contact-message"
          className="text-text-muted peer-focus:text-primary pointer-events-none absolute top-2 left-4 text-xs font-bold tracking-wider uppercase transition-all peer-placeholder-shown:top-4 peer-placeholder-shown:text-sm peer-placeholder-shown:normal-case peer-focus:top-2 peer-focus:text-xs peer-focus:font-bold peer-focus:uppercase"
        >
          Message
        </label>
      </div>
      <SubmitButton />
    </form>
  );
}
