import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import RotatingWord from "@/components/landing/RotatingWord";

afterEach(() => {
  vi.useRealTimers();
});

const words = ["apps", "sites", "tools"];

describe("<RotatingWord />", () => {
  it("announces every word once and hides the animated copy", () => {
    const { container } = render(<RotatingWord words={words} />);
    expect(screen.getByText("apps, sites, tools")).toHaveClass("sr-only");
    expect(container.querySelector(".rotating-word-track")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("reserves the size of every word so the headline never reflows", () => {
    const { container } = render(<RotatingWord words={words} />);
    const sizers = container.querySelectorAll(".rotating-word-sizer");
    expect([...sizers].map((s) => s.textContent)).toEqual(words);
  });

  it("cycles to the next word on each interval", () => {
    vi.useFakeTimers();
    const { container } = render(
      <RotatingWord words={words} interval={1000} />
    );
    // The outgoing word stays mounted while it animates out, so check the
    // rendered items rather than the first one.
    const visible = () =>
      [...container.querySelectorAll(".rotating-word-item")].map(
        (item) => item.textContent
      );
    expect(visible()).toEqual(["apps"]);
    act(() => vi.advanceTimersByTime(1000));
    expect(visible()).toContain("sites");
    act(() => vi.advanceTimersByTime(2000));
    expect(visible()).toContain("apps");
  });

  it("stays on the first word when there is only one", () => {
    vi.useFakeTimers();
    const { container } = render(
      <RotatingWord words={["solo"]} interval={10} />
    );
    act(() => vi.advanceTimersByTime(100));
    expect(container.querySelector(".rotating-word-item")).toHaveTextContent(
      "solo"
    );
  });
});
