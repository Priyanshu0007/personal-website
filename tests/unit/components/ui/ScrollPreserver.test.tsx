import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import ScrollPreserver from "@/components/ui/ScrollPreserver";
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

    it("starts at the top on the first visit", () => {
      render(<ScrollPreserver />);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
    });

    it("saves the position on scroll", () => {
      render(<ScrollPreserver />);
      setScrollY(640);
      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });
      expect(sessionStorage.getItem(`scroll-${path}`)).toBe("640");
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

    it("always starts at the top, ignoring any saved value", () => {
      sessionStorage.setItem("scroll-/projects/kanban", "500");
      render(<ScrollPreserver />);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "instant" });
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

  it("disables smooth scrolling while restoring, then puts it back", async () => {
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
