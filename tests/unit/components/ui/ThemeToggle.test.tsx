/**
 * Unit tests for <ThemeToggle />. `next-themes` is mocked here; the real
 * provider wiring is covered in tests/integration/flows/theme.test.tsx.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import ThemeToggle from "@/components/ui/ThemeToggle";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { renderWithUser } from "@/tests/helpers/render";

const themes = vi.hoisted(() => ({
  theme: "light" as string | undefined,
  setTheme: vi.fn(),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: themes.theme, setTheme: themes.setTheme }),
}));
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

beforeEach(() => {
  themes.theme = "light";
});

describe("<ThemeToggle />", () => {
  it("renders an inert placeholder until mounted (avoids hydration mismatch)", () => {
    const { container } = renderWithUser(<ThemeToggle />);
    const placeholder = container.querySelector("button");
    expect(placeholder).toBeDisabled();
    expect(placeholder).toHaveAttribute("aria-hidden", "true");
  });

  it("becomes an accessible toggle after the first animation frame", async () => {
    renderWithUser(<ThemeToggle />);
    const button = await screen.findByRole("button", { name: "Toggle Theme" });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("id", "theme-toggle");
  });

  it("shows the moon icon in light mode and the sun icon in dark mode", async () => {
    const { unmount } = renderWithUser(<ThemeToggle />);
    const lightButton = await screen.findByRole("button", {
      name: "Toggle Theme",
    });
    expect(lightButton.querySelector("svg")).toHaveClass("lucide-moon");
    unmount();

    themes.theme = "dark";
    renderWithUser(<ThemeToggle />);
    const darkButton = await screen.findByRole("button", {
      name: "Toggle Theme",
    });
    expect(darkButton.querySelector("svg")).toHaveClass("lucide-sun");
  });

  it.each([
    ["light", "dark"],
    ["dark", "light"],
    ["system", "dark"],
    [undefined, "dark"],
  ])("switches from %s to %s and tracks it", async (current, next) => {
    themes.theme = current;
    const { user } = renderWithUser(<ThemeToggle />);
    await user.click(
      await screen.findByRole("button", { name: "Toggle Theme" })
    );

    expect(themes.setTheme).toHaveBeenCalledWith(next);
    expect(trackUserAction).toHaveBeenCalledWith(AnalyticsEvents.THEME_TOGGLE, {
      new_theme: next,
    });
  });

  it("uses the default styling when no className is passed", async () => {
    renderWithUser(<ThemeToggle />);
    const button = await screen.findByRole("button", { name: "Toggle Theme" });
    expect(button).toHaveClass("h-11", "w-11", "border-border");
    expect(button).toHaveAttribute("id", "theme-toggle");
  });

  it("replaces the default styling with a custom className", async () => {
    renderWithUser(<ThemeToggle className="my-toggle" />);
    const button = await screen.findByRole("button", { name: "Toggle Theme" });
    expect(button).toHaveAttribute("class", "my-toggle");
  });

  it("cancels the pending frame when unmounted before mounting", () => {
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { unmount } = renderWithUser(<ThemeToggle />);
    unmount();
    expect(cancel).toHaveBeenCalled();
  });
});
