/**
 * Test double for `next/link`.
 *
 * Renders a real <a> (so `getByRole("link")` works) and behaves like a client
 * side navigation: it runs the caller's onClick, then, unless the caller
 * called `preventDefault()`, records a `mockRouter.push(href)` and prevents
 * jsdom's own (unimplemented) page navigation.
 *
 * Next-only props are exposed as `data-*` attributes for assertions.
 */
import type { AnchorHTMLAttributes, MouseEvent, Ref } from "react";
import { mockRouter } from "@/tests/mocks/next-navigation";

type Href = string | { pathname?: string | null };

type NextLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: Href;
  prefetch?: boolean | null | "auto";
  scroll?: boolean;
  replace?: boolean;
  transitionTypes?: string[];
  ref?: Ref<HTMLAnchorElement>;
};

export default function Link({
  href,
  prefetch,
  scroll,
  replace,
  transitionTypes,
  onClick,
  children,
  ref,
  ...rest
}: NextLinkProps) {
  const url = typeof href === "string" ? href : (href.pathname ?? "");

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (replace) {
      mockRouter.replace(url);
    } else {
      mockRouter.push(url);
    }
  };

  return (
    <a
      ref={ref}
      href={url}
      data-prefetch={prefetch === undefined ? undefined : String(prefetch)}
      data-scroll={scroll === undefined ? undefined : String(scroll)}
      data-transition-types={transitionTypes?.join(",")}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </a>
  );
}
