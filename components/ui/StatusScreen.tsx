import type { ReactNode } from "react";
import StatusLine from "@/components/ui/StatusLine";

interface StatusScreenProps {
  id?: string;
  /** A short code shown above the title, e.g. "404". */
  code: string;
  title: string;
  body: string;
  /** The way out: buttons or links. */
  children: ReactNode;
}

/**
 * 404 and error pages: a world-tinted panel with the explanation and the way
 * out on one side and the broken line, which the visitor can mend, on the
 * other.
 */
export default function StatusScreen({
  id,
  code,
  title,
  body,
  children,
}: StatusScreenProps) {
  return (
    <section id={id} className="page-head px-3 pb-16 md:px-5">
      <div
        data-enter=""
        className="contact-panel mx-auto grid max-w-[1240px] items-center gap-10 overflow-hidden rounded-[32px] p-7 md:p-14 lg:grid-cols-[1fr_1.05fr]"
      >
        <div>
          <p className="meta">
            <span>{code}</span>
          </p>
          <h1 className="display-md mt-5 max-w-[13ch]">{title}</h1>
          <p className="text-text-secondary mt-6 max-w-[40ch] text-lg">
            {body}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">{children}</div>
        </div>
        <StatusLine className="mx-auto w-full max-w-[520px]" />
      </div>
    </section>
  );
}
