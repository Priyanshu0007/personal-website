import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import SmoothScroll, { getLenis } from "@/components/layout/SmoothScroll";
import { setPathname } from "@/tests/mocks/next-navigation";

const lenis = vi.hoisted(() => {
  const destroy = vi.fn();
  const Lenis = vi.fn(function (this: { destroy: () => void }) {
    this.destroy = destroy;
  });
  return { Lenis, destroy };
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
});

describe("<SmoothScroll />", () => {
  it("starts Lenis with anchor offsets for the fixed nav and renders nothing", () => {
    reducedMotion(false);
    const { container, unmount } = render(<SmoothScroll />);
    expect(container).toBeEmptyDOMElement();
    expect(lenis.Lenis).toHaveBeenCalledWith(
      expect.objectContaining({ autoRaf: true, anchors: { offset: -88 } })
    );
    expect(getLenis()).not.toBeNull();

    unmount();
    expect(lenis.destroy).toHaveBeenCalled();
    expect(getLenis()).toBeNull();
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
