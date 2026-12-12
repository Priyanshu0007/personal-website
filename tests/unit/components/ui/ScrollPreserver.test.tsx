import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import { StrictMode } from "react";
import ScrollPreserver, {
  SAVE_DELAY_MS,
} from "@/components/ui/ScrollPreserver";
import { setPathname } from "@/tests/mocks/next-navigation";

function setScrollY(value: number) {
  Object.defineProperty(window, "scrollY", {
    value,
    configurable: true,
    writable: true,
  });
}

let scrollTo: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  setScrollY(0);
});

describe("<ScrollPreserver />", () => {
  it("renders nothing", () => {
    const { container } = render(<ScrollPreserver />);
    expect(container).toBeEmptyDOMElement();
  });

  it("takes over scroll restoration from the browser", () => {
    window.history.scrollRestoration = "auto";
    render(<ScrollPreserver />);
    expect(window.history.scrollRestoration).toBe("manual");
  });

  describe.each(["/", "/projects"])("on the list page %s", (path) => {
    beforeEach(() => setPathname(path));

    it("restores the saved scroll position instantly", () => {
      sessionStorage.setItem(`scroll-${path}`, "1234");
      render(<ScrollPreserver />);
      expect(scrollTo).toHaveBeenCalledWith({ top: 1234, behavior: "instant" });
    });

    it("leaves the scroll alone on the first load when nothing is saved", () => {
      // The browser has already placed the page (top, #hash, or wherever the
      // user scrolled while it hydrated); jumping to the top would undo that.
      render(<ScrollPreserver />);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it("starts at the top when navigated to without a saved position", () => {
      setPathname("/uses");
      const { rerender } = render(<ScrollPreserver />);
      setPathname(path);
      rerender(<ScrollPreserver />);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
    });

    it("restores the saved position when navigated back to", () => {
      setPathname("/uses");
      const { rerender } = render(<ScrollPreserver />);
      sessionStorage.setItem(`scroll-${path}`, "720");
      setPathname(path);
      rerender(<ScrollPreserver />);
      expect(scrollTo).toHaveBeenCalledWith({ top: 720, behavior: "instant" });
    });

    it("saves the position once scrolling settles", () => {
      vi.useFakeTimers();
      try {
        render(<ScrollPreserver />);
        setScrollY(640);
        act(() => {
          window.dispatchEvent(new Event("scroll"));
        });
        // Not on every scroll event: storage writes are synchronous.
        expect(sessionStorage.getItem(`scroll-${path}`)).toBeNull();
        act(() => {
          vi.advanceTimersByTime(SAVE_DELAY_MS);
        });
        expect(sessionStorage.getItem(`scroll-${path}`)).toBe("640");
      } finally {
        vi.useRealTimers();
      }
    });

    it("saves a pending position when the page changes", () => {
      const { unmount } = render(<ScrollPreserver />);
      setScrollY(410);
      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });
      unmount();
      expect(sessionStorage.getItem(`scroll-${path}`)).toBe("410");
    });

    it("stops saving after unmount", () => {
      const { unmount } = render(<ScrollPreserver />);
      unmount();
      setScrollY(999);
      window.dispatchEvent(new Event("scroll"));
      expect(sessionStorage.getItem(`scroll-${path}`)).toBeNull();
    });
  });

  describe("on a detail page", () => {
    beforeEach(() => setPathname("/projects/kanban"));

    it("starts at the top when navigated to, ignoring any saved value", () => {
      sessionStorage.setItem("scroll-/projects/kanban", "500");
      setPathname("/projects");
      const { rerender } = render(<ScrollPreserver />);
      scrollTo.mockClear();
      setPathname("/projects/kanban");
      rerender(<ScrollPreserver />);
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
    });

    it("leaves the scroll alone on the first load, even with a saved value", () => {
      sessionStorage.setItem("scroll-/projects/kanban", "500");
      render(<ScrollPreserver />);
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it("does not record scroll positions", () => {
      render(<ScrollPreserver />);
      setScrollY(300);
      window.dispatchEvent(new Event("scroll"));
      expect(sessionStorage.length).toBe(0);
    });
  });

  it("keeps per-page positions separate", () => {
    sessionStorage.setItem("scroll-/", "100");
    sessionStorage.setItem("scroll-/projects", "900");
    setPathname("/projects");
    render(<ScrollPreserver />);
    expect(scrollTo).toHaveBeenCalledWith({ top: 900, behavior: "instant" });
  });

  it("does not jump when React re-runs the effects on the same page", () => {
    // StrictMode mounts, unmounts and re-mounts in development.
    setPathname("/projects");
    render(
      <StrictMode>
        <ScrollPreserver />
      </StrictMode>
    );
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("disables smooth scrolling while restoring, then puts it back", async () => {
    sessionStorage.setItem("scroll-/", "300");
    setPathname("/");
    document.documentElement.style.scrollBehavior = "smooth";
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });

    render(<ScrollPreserver />);
    expect(document.documentElement.style.scrollBehavior).toBe("auto");

    // Restored after two frames (after layout + paint).
    frames.shift()?.(0);
    expect(document.documentElement.style.scrollBehavior).toBe("auto");
    frames.shift()?.(0);
    expect(document.documentElement.style.scrollBehavior).toBe("smooth");
  });
});
