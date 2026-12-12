/**
 * Integration: the real next-themes provider (as configured by our
 * <ThemeProvider />) + <ThemeToggle />.
 * Checks the visible result: the `dark` class on <html> and its persistence.
 */
import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { renderWithUser } from "@/tests/helpers/render";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const html = document.documentElement;

describe("Theme switching", () => {
  it("toggles light → dark → light on <html> and remembers the choice", async () => {
    const { user } = renderWithUser(<ThemeToggle />, {
      withTheme: true,
      defaultTheme: "light",
    });
    const toggle = await screen.findByRole("button", { name: "Toggle Theme" });
    await waitFor(() => expect(html).toHaveClass("light"));

    await user.click(toggle);
    await waitFor(() => expect(html).toHaveClass("dark"));
    expect(html).not.toHaveClass("light");
    expect(localStorage.getItem("theme")).toBe("dark");
    expect(trackUserAction).toHaveBeenLastCalledWith(
      AnalyticsEvents.THEME_TOGGLE,
      { new_theme: "dark" }
    );

    await user.click(toggle);
    await waitFor(() => expect(html).toHaveClass("light"));
    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("restores a previously saved theme on load", async () => {
    localStorage.setItem("theme", "dark");
    renderWithUser(<ThemeToggle />, { withTheme: true, defaultTheme: "light" });

    const toggle = await screen.findByRole("button", { name: "Toggle Theme" });
    await waitFor(() => expect(html).toHaveClass("dark"));
    // In dark mode the toggle offers the sun icon (switch to light).
    expect(toggle.querySelector("svg")).toHaveClass("lucide-sun");
  });
});
