import type { CSSProperties, ReactNode } from "react";

interface PageHeaderProps {
  title: ReactNode;
  /** One or two sentences under the title. */
  lede?: ReactNode;
  /** Facts in one mono line above the title (kind, date, count…). */
  meta?: ReactNode;
  /** Buttons under the lede. */
  actions?: ReactNode;
  /** A way back, above everything else. */
  back?: ReactNode;
  /** `display` for index pages, `display-md` for detail pages. */
  size?: "display" | "display-md";
  className?: string;
}

const step = (i: number) => ({ "--enter-i": i }) as CSSProperties;

/**
 * The top of every inner page: a large title under the floating nav, the
 * same display type as the landing. Its parts rise in once on arrival.
 */
export default function PageHeader({
  title,
  lede,
  meta,
  actions,
  back,
  size = "display",
  className = "",
}: PageHeaderProps) {
  let i = 0;
  return (
    <header className={`page-head container ${className}`} data-enter="">
      {back && (
        <div className="mb-10 md:mb-14" style={step(i++)}>
          {back}
        </div>
      )}
      {meta && (
        <p className="meta mb-5" style={step(i++)}>
          {meta}
        </p>
      )}
      <h1
        className={`${size} ${size === "display" ? "max-w-[14ch]" : "max-w-[20ch]"}`}
        style={step(i++)}
      >
        {title}
      </h1>
      {lede && (
        <p
          className="text-text-secondary mt-6 max-w-[52ch] text-[clamp(1.0625rem,1.5vw,1.25rem)] leading-relaxed"
          style={step(i++)}
        >
          {lede}
        </p>
      )}
      {actions && (
        <div
          className="mt-9 flex flex-wrap items-center gap-3"
          style={step(i++)}
        >
          {actions}
        </div>
      )}
    </header>
  );
}
