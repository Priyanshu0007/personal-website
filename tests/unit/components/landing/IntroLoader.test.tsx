import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import IntroLoader from "@/components/landing/IntroLoader";
import {
  INTRO_EXIT_MS,
  INTRO_MAX_MS,
  markHeroReady,
  resetIntroSignals,
  whenIntroDone,
} from "@/lib/intro";

const html = document.documentElement;

beforeEach(() => {
  resetIntroSignals();
  vi.useFakeTimers();
});

afterEach(() => {
  delete html.dataset.intro;
  vi.useRealTimers();
});

describe("<IntroLoader />", () => {
  it("renders a decorative loader with the block mark and no percentage", () => {
    render(<IntroLoader />);
    const loader = screen.getByTestId("intro-loader");
    expect(loader).toHaveAttribute("aria-hidden", "true");
    expect(loader.querySelectorAll("[data-block]")).toHaveLength(19);
    expect(loader).not.toHaveTextContent(/\d/);
  });

  it("finishes straight away when the boot script skipped the intro", async () => {
    render(<IntroLoader />);
    await expect(whenIntroDone()).resolves.toBeUndefined();
    expect(html.dataset.intro).toBeUndefined();
  });

  it("lifts once the hero is ready, then releases the page", async () => {
    vi.spyOn(performance, "now").mockReturnValue(10_000);
    html.dataset.intro = "play";
    render(<IntroLoader />);
    expect(html.dataset.intro).toBe("play");

    await act(async () => {
      markHeroReady();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(html.dataset.intro).toBe("out");
    await expect(whenIntroDone()).resolves.toBeUndefined();

    await act(() => vi.advanceTimersByTimeAsync(INTRO_EXIT_MS));
    expect(html.dataset.intro).toBeUndefined();
  });

  it("never waits past the cap when the hero stays silent", async () => {
    const start = Date.now();
    vi.spyOn(performance, "now").mockImplementation(() => Date.now() - start);
    html.dataset.intro = "play";
    render(<IntroLoader />);

    await act(() => vi.advanceTimersByTimeAsync(INTRO_MAX_MS - 1));
    expect(html.dataset.intro).toBe("play");
    // Lifts as soon as the cap passes (allowing one scheduler tick).
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(html.dataset.intro).toBe("out");
  });

  it("releases the page if it unmounts mid-intro", async () => {
    html.dataset.intro = "play";
    const { unmount } = render(<IntroLoader />);
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(html.dataset.intro).toBeUndefined();
  });
});
