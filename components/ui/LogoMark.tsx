/**
 * The site mark: an indigo diamond with a square cut from its centre, the
 * same tilted square the intro loader spins. Decorative; the link around it
 * carries the accessible name.
 */
export default function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
      data-testid="logo-mark"
    >
      <rect
        x="4.5"
        y="4.5"
        width="15"
        height="15"
        rx="3"
        transform="rotate(45 12 12)"
        fill="var(--color-primary)"
      />
      <rect
        x="9.25"
        y="9.25"
        width="5.5"
        height="5.5"
        rx="1.2"
        transform="rotate(45 12 12)"
        fill="var(--color-bg)"
      />
    </svg>
  );
}
