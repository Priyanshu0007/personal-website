/**
 * Unit tests for the small presentational components in components/ui.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import BackButton from "@/components/ui/BackButton";
import ScrollProgress from "@/components/ui/ScrollProgress";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";

const themes = vi.hoisted(() => ({
  resolvedTheme: "light" as string | undefined,
}));

vi.mock("next-themes", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-themes")>()),
  useTheme: () => ({ resolvedTheme: themes.resolvedTheme }),
}));

beforeEach(() => {
  themes.resolvedTheme = "light";
});

// ── BackButton ───────────────────────────────────────────────────
describe("<BackButton />", () => {
  it("is an accessible 'Go back' button", () => {
    render(<BackButton />);
    const button = screen.getByRole("button", { name: "Go back" });
    expect(button).toHaveAttribute("id", "project-back");
    expect(button).toHaveTextContent("Back");
  });

  it("navigates back in history when clicked", async () => {
    const { user } = renderWithUser(<BackButton />);
    await user.click(screen.getByRole("button", { name: "Go back" }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

// ── ScrollProgress ───────────────────────────────────────────────
describe("<ScrollProgress />", () => {
  it("renders a fixed, desktop-only progress bar anchored to the left", () => {
    const { container } = render(<ScrollProgress />);
    const bar = container.firstElementChild;
    expect(bar).toHaveClass(
      "fixed",
      "top-0",
      "origin-left",
      "hidden",
      "md:block"
    );
  });
});

// ── ThemeProvider ────────────────────────────────────────────────
describe("<ThemeProvider />", () => {
  it("renders its children", () => {
    render(
      <ThemeProvider attribute="class">
        <p>inside</p>
      </ThemeProvider>
    );
    expect(screen.getByText("inside")).toBeInTheDocument();
  });
});
