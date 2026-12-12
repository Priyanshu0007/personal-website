/**
 * Rendering helpers for React Testing Library.
 *
 *   const { user } = renderWithUser(<ContactForm />);
 *   await user.type(screen.getByLabelText("Name"), "Ada");
 *
 * `renderWithUser` creates a `userEvent` instance before rendering, as
 * user-event recommends.
 * `withTheme: true` wraps the tree in the app's real ThemeProvider.
 */
import type { ReactElement, ReactNode } from "react";
import { render, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { onTestFinished } from "vitest";
import { ThemeProvider } from "@/components/ui/ThemeProvider";

interface RenderWithUserOptions extends Omit<RenderOptions, "wrapper"> {
  withTheme?: boolean;
  defaultTheme?: "light" | "dark" | "system";
}

export function renderWithUser(
  ui: ReactElement,
  {
    withTheme = false,
    defaultTheme = "light",
    ...options
  }: RenderWithUserOptions = {}
) {
  const user = userEvent.setup();

  const Wrapper = withTheme
    ? ({ children }: { children: ReactNode }) => (
        <ThemeProvider
          attribute="class"
          defaultTheme={defaultTheme}
          enableSystem={false}
        >
          {children}
        </ThemeProvider>
      )
    : undefined;

  return { user, ...render(ui, { wrapper: Wrapper, ...options }) };
}

/**
 * Renders an async Server Component (e.g. a page) by awaiting it first.
 *
 *   await renderServerComponent(ProjectsPage({ searchParams: Promise.resolve({}) }));
 */
export async function renderServerComponent(
  element: Promise<ReactElement> | ReactElement,
  options?: RenderWithUserOptions
) {
  return renderWithUser(await element, options);
}

/**
 * Server-renders a tree to HTML the way Next streams a page, waiting for every
 * <Suspense> boundary (including nested async Server Components), and mounts
 * the HTML into document.body so `screen` queries work. The result is static:
 * no event handlers are attached, so use `renderServerComponent` when the test
 * needs to interact. The container is removed when the test finishes.
 *
 *   await prerenderToDocument(await Home());
 *   expect(screen.getByText("Featured project")).toBeInTheDocument();
 */
export async function prerenderToDocument(element: ReactElement) {
  const { prerender } = await import("react-dom/static");
  const { prelude } = await prerender(element);
  const container = document.createElement("div");
  container.innerHTML = await new Response(prelude).text();
  revealStreamedSegments(container);
  document.body.appendChild(container);
  onTestFinished(() => container.remove());
  return { container };
}

/**
 * React streams resolved Suspense content as `<div hidden id="S:n">` and
 * swaps it in with inline scripts, which never run under innerHTML. This does
 * the same swap: the segment replaces the boundary's fallback (`B:n`) or a
 * placeholder (`P:n`).
 */
function revealStreamedSegments(root: HTMLElement) {
  let segment: Element | null;
  while ((segment = root.querySelector('div[hidden][id^="S:"]'))) {
    const n = segment.id.slice(2);
    const content = document.createDocumentFragment();
    while (segment.firstChild) content.appendChild(segment.firstChild);
    segment.remove();

    const placeholder = root.querySelector(`template[id="P:${n}"]`);
    if (placeholder) {
      placeholder.replaceWith(content);
      continue;
    }
    const boundary = root.querySelector(`template[id="B:${n}"]`);
    if (!boundary) continue;
    // Drop the fallback: everything after the template up to the matching
    // `<!--/$-->`, skipping over nested boundaries.
    let depth = 0;
    let node = boundary.nextSibling;
    while (node) {
      const next: ChildNode | null = node.nextSibling;
      if (node.nodeType === Node.COMMENT_NODE) {
        const text = (node as Comment).data;
        if (text === "/$") {
          if (depth === 0) break;
          depth--;
        } else if (text.startsWith("$")) {
          depth++;
        }
      }
      node.remove();
      node = next;
    }
    boundary.replaceWith(content);
  }
  root.querySelectorAll("script").forEach((script) => script.remove());
}
