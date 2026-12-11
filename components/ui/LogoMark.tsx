/**
 * The site mark: the "PG" monogram on an indigo tile, the same mark as the
 * favicon. Decorative; the link around it carries the accessible name.
 */
export default function LogoMark({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid="logo-mark"
      className={`bg-primary text-on-primary inline-grid shrink-0 place-items-center rounded-[9px] font-sans text-[0.75rem] leading-none font-bold tracking-[-0.06em] ${className}`}
    >
      PG
    </span>
  );
}
