/**
 * Every route error boundary has the same contract: log the error, report it
 * to analytics with the route it came from, show a friendly message, and let
 * the user retry or leave. One parameterised suite checks all of them.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import type { ComponentType } from "react";
import GlobalError from "@/app/error";
import BlogsError from "@/app/blogs/error";
import ProjectsError from "@/app/projects/error";
import ProjectDetailError from "@/app/projects/[slug]/error";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

type ErrorBoundary = ComponentType<{
  error: Error & { digest?: string };
  reset: () => void;
}>;

const boundaries: {
  name: string;
  Component: ErrorBoundary;
  pagePath: string;
  heading: string;
  escapeLabel: string;
  escapeHref: string;
}[] = [
  {
    name: "app/error (global)",
    Component: GlobalError,
    pagePath: "global",
    heading: "Something went wrong",
    escapeLabel: "Go home",
    escapeHref: "/",
  },
  {
    name: "app/blogs/error",
    Component: BlogsError,
    pagePath: "/blogs",
    heading: "Failed to load articles",
    escapeLabel: "Go home",
    escapeHref: "/",
  },
  {
    name: "app/projects/error",
    Component: ProjectsError,
    pagePath: "/projects",
    heading: "Failed to load projects",
    escapeLabel: "Go home",
    escapeHref: "/",
  },
  {
    name: "app/projects/[slug]/error",
    Component: ProjectDetailError,
    pagePath: "/projects/[slug]",
    heading: "Something went wrong",
    escapeLabel: "Back to projects",
    escapeHref: "/projects",
  },
];

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe.each(boundaries)(
  "$name",
  ({ Component, pagePath, heading, escapeLabel, escapeHref }) => {
    const makeError = (digest?: string) =>
      Object.assign(new Error("Database exploded"), digest ? { digest } : {});

    it("shows a friendly h1 heading", () => {
      renderWithUser(<Component error={makeError()} reset={vi.fn()} />);
      expect(
        screen.getByRole("heading", { level: 1, name: heading })
      ).toBeInTheDocument();
    });

    it("never leaks the raw error message to the user", () => {
      renderWithUser(<Component error={makeError()} reset={vi.fn()} />);
      expect(screen.queryByText(/Database exploded/)).not.toBeInTheDocument();
    });

    it("logs the error to the console", () => {
      const error = makeError();
      renderWithUser(<Component error={error} reset={vi.fn()} />);
      expect(console.error).toHaveBeenCalledWith(
        ...(pagePath === "global" ? [error] : [expect.any(String), error])
      );
    });

    it("reports ERROR_OCCURRED with the route and digest", () => {
      renderWithUser(<Component error={makeError("abc123")} reset={vi.fn()} />);
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.ERROR_OCCURRED,
        {
          error_message: "Database exploded",
          error_digest: "abc123",
          page_path: pagePath,
          error_type: "page_error",
        }
      );
    });

    it("reports digest 'none' when Next did not attach one", () => {
      renderWithUser(<Component error={makeError()} reset={vi.fn()} />);
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.ERROR_OCCURRED,
        expect.objectContaining({ error_digest: "none" })
      );
    });

    it("reports each error only once across re-renders", () => {
      const error = makeError();
      const { rerender } = renderWithUser(
        <Component error={error} reset={vi.fn()} />
      );
      rerender(<Component error={error} reset={vi.fn()} />);
      expect(trackUserAction).toHaveBeenCalledTimes(1);
    });

    it("retries the segment via reset() when 'Try Again' is clicked", async () => {
      const reset = vi.fn();
      const { user } = renderWithUser(
        <Component error={makeError()} reset={reset} />
      );
      await user.click(screen.getByRole("button", { name: /Try again/ }));
      expect(reset).toHaveBeenCalledTimes(1);
    });

    it(`offers an escape link to ${escapeHref}`, async () => {
      const { user } = renderWithUser(
        <Component error={makeError()} reset={vi.fn()} />
      );
      const link = screen.getByRole("link", { name: escapeLabel });
      expect(link).toHaveAttribute("href", escapeHref);
      await user.click(link);
      expect(mockRouter.push).toHaveBeenCalledWith(escapeHref);
    });
  }
);
