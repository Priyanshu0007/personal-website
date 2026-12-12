import ContactForm from "@/components/ui/ContactForm";

interface ContactPanelProps {
  id?: string;
  /** The landing's mono label above the heading. */
  eyebrow?: string;
  heading: string;
  subheading: string;
}

/**
 * The contact block: a world-tinted panel with the pitch on one side and the
 * form on a white card on the other. Used by the landing and /resume.
 */
export default function ContactPanel({
  id = "contact",
  eyebrow,
  heading,
  subheading,
}: ContactPanelProps) {
  return (
    <section id={id} className="px-3 pb-10 md:px-5">
      <div
        data-reveal=""
        className="contact-panel grid gap-10 rounded-[32px] p-7 md:p-14 lg:grid-cols-[1.1fr_1fr] lg:gap-16"
      >
        <div className="flex flex-col">
          {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
          <h2 className="display-md max-w-[10ch]">{heading}</h2>
          <p className="text-text-secondary mt-6 max-w-[36ch] text-lg">
            {subheading}
          </p>
        </div>
        <div className="bg-surface text-text rounded-[24px] p-6 shadow-[0_30px_60px_-40px_rgba(10,11,31,0.4)] md:p-8">
          <ContactForm />
        </div>
      </div>
    </section>
  );
}
