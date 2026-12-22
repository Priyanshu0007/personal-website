import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import SmoothScroll, { getLenis } from "@/components/layout/SmoothScroll";
import { setPathname } from "@/tests/mocks/next-navigation";

const lenis = vi.hoisted(() => {
  const destroy = vi.fn();
  const stop = vi.fn();
  const start = vi.fn();
  const Lenis = vi.fn(function (this: Record<string, () => void>) {
    Object.assign(this, { destroy, stop, start, raf: vi.fn() });
  });
  return { Lenis, destroy, stop, start };
});

vi.mock("lenis", () => ({ default: lenis.Lenis }));

const reducedMotion = (matches: boolean) =>
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );

beforeEach(() => {
  setPathname("/");
  delete document.documentElement.dataset.intro;
});

describe("<SmoothScroll />", () => {
  it("starts Lenis with anchor offsets for the fixed nav and nested scrolling, and renders nothing", () => {
    reducedMotion(false);
    const { container, unmount } = render(<SmoothScroll />);
    expect(container).toBeEmptyDOMElement();
    expect(lenis.Lenis).toHaveBeenCalledWith(
      expect.objectContaining({
        autoRaf: false,
        anchors: { offset: -88 },
        // Nested scrollers (the PDF viewer) hand the wheel back to the page.
        allowNestedScroll: true,
      })
    );
    expect(getLenis()).not.toBeNull();

    unmount();
    expect(lenis.destroy).toHaveBeenCalled();
    expect(getLenis()).toBeNull();
  });

  it("pauses while the landing intro holds the page", async () => {
    reducedMotion(false);
    document.documentElement.dataset.intro = "play";
    const { unmount } = render(<SmoothScroll />);
    expect(lenis.stop).toHaveBeenCalledTimes(1);

    // It scrolls again as the loader starts to leave, not once it has gone.
    document.documentElement.dataset.intro = "out";
    await waitFor(() => expect(lenis.start).toHaveBeenCalledTimes(1));
    unmount();
  });

  it("keeps native scrolling under prefers-reduced-motion", () => {
    reducedMotion(true);
    render(<SmoothScroll />);
    expect(lenis.Lenis).not.toHaveBeenCalled();
    expect(getLenis()).toBeNull();
  });

  it.each(["/admin", "/admin/login"])(
    "keeps native scrolling on %s",
    (path) => {
      reducedMotion(false);
      setPathname(path);
      render(<SmoothScroll />);
      expect(lenis.Lenis).not.toHaveBeenCalled();
    }
  );
});
