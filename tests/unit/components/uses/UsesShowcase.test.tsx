import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import UsesShowcase, { IDLE_STEP_MS } from "@/components/uses/UsesShowcase";
import type { UsesSection } from "@/types";
import { renderWithUser } from "@/tests/helpers/render";

const scene = vi.hoisted(() => ({
  firstFrame: Promise.resolve(),
  resize: vi.fn(),
  morph: vi.fn(),
  setPointer: vi.fn(),
  tap: vi.fn(),
  setPalette: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
}));
const createUsesScene = vi.hoisted(() => vi.fn(async () => scene));
const hasWebGPU = vi.hoisted(() => vi.fn(async () => true));
const lenis = vi.hoisted(() => ({ scrollTo: vi.fn() }));
const getLenis = vi.hoisted(() => vi.fn<() => typeof lenis | null>(() => null));
const shapes = vi.hoisted(() => ({
  SHAPE_RASTER: 4,
  rasterSvg: vi.fn(async () => new Uint8ClampedArray(16)),
}));

vi.mock("@/lib/gpu/usesScene", () => ({ createUsesScene }));
vi.mock("@/lib/gpu/usesShapes", () => shapes);
vi.mock("@/lib/gpu/support", () => ({ hasWebGPU }));
vi.mock("@/components/layout/SmoothScroll", () => ({ getLenis }));

const sections: UsesSection[] = [
  {
    id: "development",
    title: "Development",
    icon: "code",
    items: [
      { name: "React Native & Expo", description: "Mobile apps." },
      { name: "TypeScript", description: "Types." },
    ],
  },
  {
    id: "ai",
    title: "AI Tools",
    icon: "sparkles",
    items: [{ name: "Claude Code", description: "In the terminal." }],
  },
];

/**
 * An IntersectionObserver the test drives: `fire` reports targets entering
 * or leaving, for the observer whose root margin matches.
 */
interface DrivenEntry {
  callback: IntersectionObserverCallback;
  margin: string;
  targets: Element[];
}
const observers: DrivenEntry[] = [];
class Driven {
  private entry: DrivenEntry;
  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit
  ) {
    this.entry = { callback, margin: options?.rootMargin ?? "", targets: [] };
    observers.push(this.entry);
  }
  observe(target: Element) {
    this.entry.targets.push(target);
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
function fire(margin: RegExp, target: Element, isIntersecting: boolean) {
  for (const observer of observers) {
    if (!margin.test(observer.margin)) continue;
    act(() =>
      observer.callback(
        [{ target, isIntersecting } as IntersectionObserverEntry],
        observer as unknown as IntersectionObserver
      )
    );
  }
}
const READING_BAND = /^-38%/;
const NEAR_STAGE = /^200px/;

const stage = () => document.querySelector<HTMLElement>(".uses-stage")!;
const shelf = (id: string) => document.getElementById(`shelf-${id}`)!;
const hudTitle = () => document.querySelector(".uses-hud-title");

afterEach(() => {
  observers.length = 0;
  vi.useRealTimers();
});

describe("<UsesShowcase />", () => {
  it("renders each shelf with its icon, heading and picks", () => {
    renderWithUser(<UsesShowcase sections={sections} />);

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)
    ).toEqual(["Development", "AI Tools"]);
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)
    ).toEqual(["React Native & Expo", "TypeScript", "Claude Code"]);
    expect(
      screen.getByRole("img", { name: "Development icon" }).querySelector("svg")
    ).toBeInTheDocument();
    expect(shelf("ai")).toHaveTextContent("Shelf 02 · 1 picks");
    expect(shelf("ai")).toHaveAttribute("aria-labelledby", "uses-ai");
  });

  it("keeps the stage's pictures and canvas out of the accessibility tree", () => {
    renderWithUser(<UsesShowcase sections={sections} />);
    expect(stage().querySelector("canvas")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    const still = stage().querySelector(".uses-still")!;
    expect(still).toHaveAttribute("aria-hidden", "true");
    // The toolbox, then one icon per shelf.
    expect(still.querySelectorAll("[data-shape] svg")).toHaveLength(3);
  });

  it("follows the shelf in the reading band, on the stage and the shelf", () => {
    vi.stubGlobal("IntersectionObserver", Driven);
    renderWithUser(<UsesShowcase sections={sections} />);

    expect(hudTitle()).toHaveTextContent("Everything I reach for");
    expect(stage().querySelector('[data-shape="0"]')).toHaveAttribute(
      "data-on"
    );

    fire(READING_BAND, shelf("ai"), true);
    expect(hudTitle()).toHaveTextContent("AI Tools");
    expect(stage()).toHaveTextContent("Shelf 02 / 02");
    expect(shelf("ai")).toHaveAttribute("data-focus");
    expect(stage().querySelector('[data-shape="2"]')).toHaveAttribute(
      "data-on"
    );
    expect(
      screen.getByRole("button", { name: "Jump to AI Tools" })
    ).toHaveAttribute("aria-current", "true");

    // Leaving the band between shelves keeps the last one.
    fire(READING_BAND, shelf("ai"), false);
    expect(shelf("ai")).toHaveAttribute("data-focus");

    // Back above the first shelf, the stage is on its own again.
    vi.spyOn(shelf("development"), "getBoundingClientRect").mockReturnValue({
      top: 2000,
    } as DOMRect);
    fire(READING_BAND, shelf("development"), false);
    expect(shelf("ai")).not.toHaveAttribute("data-focus");
    expect(hudTitle()).toHaveTextContent("Everything I reach for");
  });

  it("plays through its shapes on its own while no shelf is read", () => {
    vi.useFakeTimers();
    vi.stubGlobal("IntersectionObserver", Driven);
    hasWebGPU.mockResolvedValue(false);
    render(<UsesShowcase sections={sections} />);
    fire(NEAR_STAGE, stage(), true);

    act(() => vi.advanceTimersByTime(IDLE_STEP_MS));
    expect(hudTitle()).toHaveTextContent("Development");
    act(() => vi.advanceTimersByTime(IDLE_STEP_MS * 2));
    expect(hudTitle()).toHaveTextContent("Everything I reach for");

    // A shelf in the band takes over and stops the reel.
    fire(READING_BAND, shelf("development"), true);
    act(() => vi.advanceTimersByTime(IDLE_STEP_MS * 3));
    expect(hudTitle()).toHaveTextContent("Development");
    hasWebGPU.mockResolvedValue(true);
  });

  it("jumps to a shelf from the stage's dial", async () => {
    const { user } = renderWithUser(<UsesShowcase sections={sections} />);
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    vi.spyOn(shelf("ai"), "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 900, 300, 400)
    );
    const jump = () =>
      user.click(
        within(screen.getByRole("navigation", { name: "Shelves" })).getByRole(
          "button",
          { name: "Jump to AI Tools" }
        )
      );

    // Without Lenis the window scrolls itself, the shelf just under the nav.
    await jump();
    expect(scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ top: 900 - 110 })
    );

    // Lenis gets a number: given the element it would also subtract the
    // shelf's scroll-margin and land far above the shelf.
    getLenis.mockReturnValue(lenis);
    await jump();
    expect(lenis.scrollTo).toHaveBeenCalledWith(900 - 110);
  });

  it("never fetches the scene without WebGPU", async () => {
    vi.stubGlobal("IntersectionObserver", Driven);
    hasWebGPU.mockResolvedValueOnce(false);
    render(<UsesShowcase sections={sections} />);
    fire(NEAR_STAGE, stage(), true);

    await vi.waitFor(() => expect(hasWebGPU).toHaveBeenCalled());
    await Promise.resolve();
    expect(createUsesScene).not.toHaveBeenCalled();
    expect(stage()).not.toHaveAttribute("data-live");
  });

  it("boots the board with the toolbox and one shape per shelf, then morphs", async () => {
    vi.stubGlobal("IntersectionObserver", Driven);
    const { unmount } = render(<UsesShowcase sections={sections} />);
    fire(NEAR_STAGE, stage(), true);

    await vi.waitFor(() => expect(stage()).toHaveAttribute("data-live"));
    expect(shapes.rasterSvg).toHaveBeenCalledTimes(3);
    const [canvas, options] = createUsesScene.mock.calls[0] as unknown as [
      HTMLCanvasElement,
      { masks: unknown[]; maskSize: number; still: boolean },
    ];
    expect(canvas).toBe(stage().querySelector("canvas"));
    expect(options.masks).toHaveLength(3);
    expect(options.maskSize).toBe(shapes.SHAPE_RASTER);
    expect(options.still).toBe(false);
    expect(scene.morph).toHaveBeenLastCalledWith(0);
    expect(scene.start).toHaveBeenCalled();

    fire(READING_BAND, shelf("ai"), true);
    expect(scene.morph).toHaveBeenLastCalledWith(2);

    // A click on the board (not the dial) sends a ripple.
    act(() => stage().querySelector("canvas")!.click());
    expect(scene.tap).toHaveBeenCalled();

    unmount();
    expect(scene.destroy).toHaveBeenCalled();
  });

  describe("with the live board", () => {
    const canvas = () => stage().querySelector("canvas")!;

    const bootLive = async () => {
      vi.stubGlobal("IntersectionObserver", Driven);
      const result = render(<UsesShowcase sections={sections} />);
      fire(NEAR_STAGE, stage(), true);
      await vi.waitFor(() => expect(stage()).toHaveAttribute("data-live"));
      // The canvas fills a 300×300 stage at (10, 20).
      canvas().getBoundingClientRect = () =>
        ({ left: 10, top: 20, width: 300, height: 300 }) as DOMRect;
      return result;
    };

    const pointer = (
      type: string,
      init: PointerEventInit = {},
      target: Element = stage()
    ) =>
      act(() => {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerType: "mouse",
            ...init,
          })
        );
      });

    it("lifts the pegs under the mouse, in the canvas' own pixels", async () => {
      await bootLive();
      pointer("pointermove", { clientX: 110, clientY: 70 });
      expect(scene.setPointer).toHaveBeenLastCalledWith({ x: 100, y: 50 });

      pointer("pointerleave");
      expect(scene.setPointer).toHaveBeenLastCalledWith(null);
    });

    it("keeps the board still under the title and the tag", async () => {
      await bootLive();
      const foot = stage().querySelector(".uses-hud-foot")!;
      foot.getBoundingClientRect = () =>
        ({ left: 0, top: 250, right: 300, bottom: 320 }) as DOMRect;
      pointer("pointermove", { clientX: 50, clientY: 300 });
      expect(scene.setPointer).toHaveBeenLastCalledWith(null);
      pointer("pointermove", { clientX: 50, clientY: 100 });
      expect(scene.setPointer).toHaveBeenLastCalledWith({ x: 40, y: 80 });
    });

    it("ignores a finger sliding over the board", async () => {
      await bootLive();
      pointer("pointermove", {
        clientX: 110,
        clientY: 70,
        pointerType: "touch",
      });
      expect(scene.setPointer).not.toHaveBeenCalled();
    });

    it("ripples from the click point, but not from the dial", async () => {
      await bootLive();
      act(() => {
        canvas().dispatchEvent(
          new MouseEvent("click", { bubbles: true, clientX: 160, clientY: 170 })
        );
      });
      expect(scene.tap).toHaveBeenLastCalledWith(150, 150);

      scene.tap.mockClear();
      const [dial] = within(stage()).getAllByRole("button");
      act(() => dial!.click());
      expect(scene.tap).not.toHaveBeenCalled();
    });

    it("stops when the stage scrolls away or the tab hides", async () => {
      await bootLive();
      scene.stop.mockClear();
      fire(NEAR_STAGE, stage(), false);
      expect(scene.stop).toHaveBeenCalledOnce();

      fire(NEAR_STAGE, stage(), true);
      const state = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden");
      scene.stop.mockClear();
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(scene.stop).toHaveBeenCalledOnce();
      state.mockRestore();
    });

    it("follows a theme change", async () => {
      await bootLive();
      document.documentElement.classList.add("dark");
      await vi.waitFor(() => expect(scene.setPalette).toHaveBeenCalled());
    });

    it("keeps the CSS pictures when the scene fails to build", async () => {
      vi.stubGlobal("IntersectionObserver", Driven);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      createUsesScene.mockRejectedValueOnce(new Error("device lost"));
      render(<UsesShowcase sections={sections} />);
      fire(NEAR_STAGE, stage(), true);
      await vi.waitFor(() =>
        expect(warn).toHaveBeenCalledWith(
          "[uses] WebGPU stage unavailable:",
          expect.any(Error)
        )
      );
      expect(stage()).not.toHaveAttribute("data-live");
    });

    it("throws away a scene that arrives after the page is gone", async () => {
      vi.stubGlobal("IntersectionObserver", Driven);
      let finish!: (value: typeof scene) => void;
      createUsesScene.mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve))
      );
      const { unmount } = render(<UsesShowcase sections={sections} />);
      fire(NEAR_STAGE, stage(), true);
      await vi.waitFor(() => expect(createUsesScene).toHaveBeenCalled());
      unmount();
      await act(async () => finish(scene));
      expect(scene.destroy).toHaveBeenCalledOnce();
      expect(scene.morph).not.toHaveBeenCalled();
    });
  });
});
