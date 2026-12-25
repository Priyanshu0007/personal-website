import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import MergeGraph, {
  type MergeGraphHandle,
} from "@/components/landing/MergeGraph";
import { buildMergeGraph } from "@/lib/gpu/mergeLayout";

const counts = vi.hoisted(() => ({
  listener: null as null | ((counts: number[], done: boolean) => void),
}));
const scene = vi.hoisted(() => ({
  firstFrame: Promise.resolve(),
  resize: vi.fn(),
  play: vi.fn(),
  setFocus: vi.fn(),
  setPointer: vi.fn(),
  setPalette: vi.fn(),
  onCounts: vi.fn((listener: (counts: number[], done: boolean) => void) => {
    counts.listener = listener;
  }),
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
}));
const createMergeScene = vi.hoisted(() => vi.fn(async () => scene));
const hasWebGPU = vi.hoisted(() => vi.fn(async () => true));

vi.mock("@/lib/gpu/mergeScene", () => ({ createMergeScene }));
vi.mock("@/lib/gpu/support", () => ({ hasWebGPU }));

const graph = buildMergeGraph({
  repos: [
    { repo: "acme/widgets", merged: 2 },
    { repo: "other/lib", merged: 1 },
  ],
  timeline: [
    { repo: "acme/widgets", openedAt: null, mergedAt: "2026-01-10T00:00:00Z" },
    { repo: "other/lib", openedAt: null, mergedAt: "2026-02-01T00:00:00Z" },
    { repo: "acme/widgets", openedAt: null, mergedAt: "2026-03-01T00:00:00Z" },
  ],
  asOf: "2026-06-01T00:00:00Z",
})!;

/** An IntersectionObserver that reports the target on screen at once. */
class OnScreen {
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

class NoResize {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const renderGraph = (ref = createRef<MergeGraphHandle>()) => {
  render(
    <MergeGraph
      ref={ref}
      graph={graph}
      login="someone"
      asOf="2026-06-01T00:00:00Z"
      hint="Each curve is a pull request."
    />
  );
  return ref;
};

describe("<MergeGraph />", () => {
  it("rests the live dot's pulse while the panel is off screen", () => {
    let report: (isIntersecting: boolean) => void = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class extends OnScreen {
        constructor(callback: IntersectionObserverCallback) {
          super(callback);
          report = (isIntersecting) =>
            callback(
              [{ isIntersecting } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver
            );
        }
      }
    );
    renderGraph();
    const panel = document.querySelector(".merge-panel");
    expect(panel).not.toHaveAttribute("data-idle");
    act(() => report(false));
    expect(panel).toHaveAttribute("data-idle");
    act(() => report(true));
    expect(panel).not.toHaveAttribute("data-idle");
  });

  beforeEach(() => {
    counts.listener = null;
  });

  it("labels every trunk with a link and its merge count", () => {
    renderGraph();
    expect(
      screen.getByRole("link", { name: /^acme\/widgets2\s*merged$/ })
    ).toHaveAttribute("href", "https://github.com/acme/widgets");
    expect(
      screen.getByRole("link", { name: /^other\/lib1\s*merged$/ })
    ).toHaveAttribute("target", "_blank");
    expect(screen.getByText("Each curve is a pull request.")).toBeVisible();
    expect(screen.getByText(/Live from GitHub · Jun 1/)).toBeInTheDocument();
  });

  it("draws the still: a trunk per repository and a curve per merge", () => {
    renderGraph();
    const still = document.querySelector(".merge-still")!;
    expect(still).toHaveAttribute("aria-hidden", "true");
    expect(still.querySelectorAll(".merge-trunk")).toHaveLength(2);
    expect(still.querySelectorAll(".merge-branch")).toHaveLength(3);
    expect(document.querySelectorAll(".merge-node")).toHaveLength(3);
  });

  it("puts a lane in focus from outside and dims the rest", () => {
    const ref = renderGraph();
    act(() => ref.current?.focus(1, -1));
    const [first, second] = screen.getAllByRole("listitem");
    expect(second).toHaveAttribute("data-lit");
    expect(first).not.toHaveAttribute("data-lit");
    expect(document.querySelector(".merge-board")).toHaveAttribute(
      "data-focus"
    );

    act(() => ref.current?.focus(-1, -1));
    expect(document.querySelector(".merge-board")).not.toHaveAttribute(
      "data-focus"
    );
  });

  describe("live scene", () => {
    /** Answers `query` as matching; everything else doesn't. */
    const media = (...matching: string[]) =>
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: matching.includes(query),
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }));

    beforeEach(() => {
      vi.stubGlobal("IntersectionObserver", OnScreen);
      vi.stubGlobal("ResizeObserver", NoResize);
      media();
      // jsdom reports the host's core count; CI runners have 4, which
      // would make every run a weak device.
      vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(8);
      Object.defineProperty(navigator, "gpu", {
        value: {},
        configurable: true,
      });
    });

    afterEach(() => {
      Reflect.deleteProperty(navigator, "gpu");
    });

    const plot = () => document.querySelector<HTMLElement>(".merge-plot")!;
    const waitLive = () =>
      vi.waitFor(() => expect(plot()).toHaveAttribute("data-live"));

    it("boots with WebGPU and ticks the counts with it", async () => {
      const ref = renderGraph();
      await waitLive();
      expect(createMergeScene).toHaveBeenCalledWith(
        document.querySelector(".merge-canvas"),
        expect.objectContaining({ graph, lite: false })
      );
      expect(scene.start).toHaveBeenCalled();
      expect(scene.play).toHaveBeenCalled();

      act(() => counts.listener?.([1, 0], false));
      const [first, second] = document.querySelectorAll("[data-count]");
      expect(first).toHaveTextContent("1");
      expect(second).toHaveTextContent("0");
      act(() => counts.listener?.([1, 1], true));
      expect(first).toHaveTextContent("2");
      expect(second).toHaveTextContent("1");

      act(() => ref.current?.focus(0, 2));
      expect(scene.setFocus).toHaveBeenLastCalledWith(0, 2);
    });

    it("runs the lite scene on touch devices", async () => {
      media("(pointer: coarse)");
      renderGraph();
      await waitLive();
      expect(createMergeScene).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ lite: true })
      );
    });

    it("runs the lite scene on a device with few cores", async () => {
      vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(4);
      renderGraph();
      await waitLive();
      expect(createMergeScene).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ lite: true })
      );
    });

    it("keeps the still and never loads the scene without an adapter", async () => {
      hasWebGPU.mockResolvedValueOnce(false);
      renderGraph();
      await vi.waitFor(() => expect(hasWebGPU).toHaveBeenCalled());
      await act(async () => {});
      expect(createMergeScene).not.toHaveBeenCalled();
      expect(plot()).not.toHaveAttribute("data-live");
    });

    it("keeps the still under reduced motion", async () => {
      media("(prefers-reduced-motion: reduce)");
      renderGraph();
      await act(async () => {});
      expect(hasWebGPU).not.toHaveBeenCalled();
      expect(createMergeScene).not.toHaveBeenCalled();
    });

    it("keeps the still when the scene fails to build", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      createMergeScene.mockRejectedValueOnce(new Error("shader refused"));
      renderGraph();
      await vi.waitFor(() =>
        expect(warn).toHaveBeenCalledWith(
          "[open source] WebGPU graph unavailable:",
          expect.any(Error)
        )
      );
      expect(plot()).not.toHaveAttribute("data-live");
    });

    it("pauses in a hidden tab and follows a theme change", async () => {
      renderGraph();
      await waitLive();

      const state = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden");
      scene.stop.mockClear();
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(scene.stop).toHaveBeenCalledOnce();

      state.mockReturnValue("visible");
      scene.start.mockClear();
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(scene.start).toHaveBeenCalledOnce();

      document.documentElement.classList.add("dark");
      await vi.waitFor(() => expect(scene.setPalette).toHaveBeenCalled());
    });

    it("destroys the scene on unmount and puts the real totals back", async () => {
      const { unmount } = render(
        <MergeGraph
          graph={graph}
          login="someone"
          asOf="2026-06-01T00:00:00Z"
          hint="hint"
        />
      );
      await waitLive();
      act(() => counts.listener?.([0, 0], false));
      const labels = Array.from(document.querySelectorAll("[data-count]"));
      expect(labels.map((el) => el.textContent)).toEqual(["0", "0"]);

      unmount();
      expect(scene.destroy).toHaveBeenCalledOnce();
      expect(labels.map((el) => el.textContent)).toEqual(["2", "1"]);
    });

    it("throws away a scene that finishes building after unmount", async () => {
      let finish!: (value: typeof scene) => void;
      createMergeScene.mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve))
      );
      const { unmount } = render(
        <MergeGraph graph={graph} login="me" asOf="2026-06-01" hint="h" />
      );
      await vi.waitFor(() => expect(createMergeScene).toHaveBeenCalled());
      unmount();
      await act(async () => finish(scene));
      expect(scene.destroy).toHaveBeenCalledOnce();
      expect(scene.start).not.toHaveBeenCalled();
    });
  });

  describe("pointer", () => {
    const board = () => document.querySelector<HTMLElement>(".merge-board")!;
    const lit = () =>
      Array.from(document.querySelectorAll("li[data-lane][data-lit]")).map(
        (el) => (el as HTMLElement).dataset.lane
      );

    /** Gives the plot a 1000×400 box at the page origin. */
    const sizePlot = () => {
      const plot = document.querySelector<HTMLElement>(".merge-plot")!;
      plot.getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 1000, height: 400 }) as DOMRect;
    };

    const move = (target: Element, clientX: number, clientY: number) =>
      act(() => {
        target.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            clientX,
            clientY,
            pointerType: "mouse",
          })
        );
      });

    it("lights the lane nearest the pointer and clears when it leaves", () => {
      renderGraph();
      sizePlot();
      const second = graph.lanes[1]!;
      move(board(), 500, second.y * 400);
      expect(lit()).toEqual(["1"]);
      expect(board()).toHaveAttribute("data-focus");

      act(() => {
        board().dispatchEvent(new PointerEvent("pointerleave"));
      });
      expect(lit()).toEqual([]);
      expect(board()).not.toHaveAttribute("data-focus");
    });

    it("lights nothing when the pointer is far from every lane", () => {
      renderGraph();
      sizePlot();
      move(board(), 500, graph.youY * 400);
      expect(lit()).toEqual([]);
    });

    it("clears the focus when the pointer runs off the plot", () => {
      renderGraph();
      sizePlot();
      move(board(), 500, graph.lanes[0]!.y * 400);
      expect(lit()).toEqual(["0"]);
      move(board(), 1200, graph.lanes[0]!.y * 400);
      expect(lit()).toEqual([]);
    });

    it("lights a lane from its label", () => {
      renderGraph();
      sizePlot();
      move(screen.getByRole("link", { name: /other\/lib/ }), 0, 0);
      expect(lit()).toEqual(["1"]);
    });

    it("ignores touch moves (they scroll the page)", () => {
      renderGraph();
      sizePlot();
      act(() => {
        board().dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: true,
            clientX: 500,
            clientY: graph.lanes[0]!.y * 400,
            pointerType: "touch",
          })
        );
      });
      expect(lit()).toEqual([]);
    });

    it("lights the tapped lane on touch for a moment", () => {
      vi.useFakeTimers();
      try {
        vi.stubGlobal("matchMedia", (query: string) => ({
          matches: query === "(pointer: coarse)",
          media: query,
          addEventListener() {},
          removeEventListener() {},
        }));
        renderGraph();
        sizePlot();
        act(() => {
          board().dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              clientY: graph.lanes[0]!.y * 400,
            })
          );
        });
        expect(lit()).toEqual(["0"]);
        act(() => vi.advanceTimersByTime(1800));
        expect(lit()).toEqual([]);
      } finally {
        vi.useRealTimers();
      }
    });

    it("does nothing on a mouse click", () => {
      renderGraph();
      sizePlot();
      act(() => {
        board().dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            clientY: graph.lanes[0]!.y * 400,
          })
        );
      });
      expect(lit()).toEqual([]);
    });
  });
});
