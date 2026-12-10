/**
 * Unit tests for the small presentational components in components/ui.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import BackButton from "@/components/ui/BackButton";
import BackgroundOrbs from "@/components/ui/BackgroundOrbs";
import HeroShapes from "@/components/ui/HeroShapes";
import HobbyCard from "@/components/ui/HobbyCard";
import Marquee from "@/components/ui/Marquee";
import ScrollProgress from "@/components/ui/ScrollProgress";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";
import type { Hobby } from "@/types";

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

// ── BackgroundOrbs ───────────────────────────────────────────────
describe("<BackgroundOrbs />", () => {
  const orbs = (container: HTMLElement) =>
    Array.from(container.querySelectorAll(".rounded-full"));

  it("renders three decorative, non-interactive orbs once mounted", () => {
    const { container } = render(<BackgroundOrbs />);
    expect(container.firstElementChild).toHaveClass(
      "pointer-events-none",
      "fixed"
    );
    expect(orbs(container)).toHaveLength(3);
  });

  it("uses the subtle palette in light mode", () => {
    const { container } = render(<BackgroundOrbs />);
    const [a, b, c] = orbs(container);
    expect(a).toHaveClass("bg-primary/20");
    expect(b).toHaveClass("bg-accent-purple/20");
    expect(c).toHaveClass("bg-secondary/15");
  });

  it("uses the stronger palette in dark mode", () => {
    themes.resolvedTheme = "dark";
    const { container } = render(<BackgroundOrbs />);
    const [a, b, c] = orbs(container);
    expect(a).toHaveClass("bg-primary/30");
    expect(b).toHaveClass("bg-accent-purple/30");
    expect(c).toHaveClass("bg-secondary/20");
  });
});

// ── HeroShapes ───────────────────────────────────────────────────
describe("<HeroShapes />", () => {
  it("renders four decorative orbs hidden from assistive tech and on mobile", () => {
    const { container } = render(<HeroShapes />);
    const root = container.firstElementChild;
    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root).toHaveClass("hidden", "md:block");
    expect(root?.children).toHaveLength(4);
  });
});

// ── HobbyCard ────────────────────────────────────────────────────
describe("<HobbyCard />", () => {
  const hobby: Hobby = {
    emoji: "📸",
    title: "Photography",
    description: "Street and travel photography.",
    color: "rgb(10, 20, 30)",
    tags: ["Street", "Travel"],
  };

  it("renders the emoji as a labelled image, plus title and description", () => {
    render(<HobbyCard hobby={hobby} />);
    expect(
      screen.getByRole("img", { name: "Photography icon" })
    ).toHaveTextContent("📸");
    expect(
      screen.getByRole("heading", { level: 3, name: "Photography" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Street and travel photography.")
    ).toBeInTheDocument();
  });

  it("renders tags in the hobby color", () => {
    render(<HobbyCard hobby={hobby} />);
    for (const tag of ["Street", "Travel"]) {
      expect(screen.getByText(tag)).toHaveStyle({
        backgroundColor: "rgb(10, 20, 30)",
      });
    }
  });

  it.each([
    ["undefined", undefined],
    ["empty", []],
  ])("renders no tag list when tags are %s", (_label, tags) => {
    const { container } = render(<HobbyCard hobby={{ ...hobby, tags }} />);
    expect(container.querySelectorAll(".glass-badge")).toHaveLength(0);
  });

  it("exposes the hobby color as the card glow", () => {
    const { container } = render(<HobbyCard hobby={hobby} />);
    expect(
      (container.firstElementChild as HTMLElement).style.getPropertyValue(
        "--glow-color"
      )
    ).toBe("rgb(10, 20, 30)");
  });
});

// ── Marquee ──────────────────────────────────────────────────────
describe("<Marquee />", () => {
  it("renders every item twice for a seamless loop", () => {
    render(<Marquee items={["React", "Next.js", "Expo"]} />);
    expect(screen.getAllByText("React")).toHaveLength(2);
    expect(screen.getAllByText("Next.js")).toHaveLength(2);
    expect(screen.getAllByText("Expo")).toHaveLength(2);
  });

  it("keeps the original order in both copies", () => {
    const { container } = render(<Marquee items={["A", "B"]} />);
    const labels = Array.from(
      container.querySelectorAll(".marquee-track > span")
    ).map((el) => el.textContent);
    expect(labels).toEqual(["A", "B", "A", "B"]);
  });

  it("handles duplicate items without key collisions", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Marquee items={["Same", "Same"]} />);
    expect(screen.getAllByText("Same")).toHaveLength(4);
    expect(error).not.toHaveBeenCalled();
  });

  it("renders an empty track for no items", () => {
    const { container } = render(<Marquee items={[]} />);
    expect(container.querySelector(".marquee-track")).toBeEmptyDOMElement();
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
