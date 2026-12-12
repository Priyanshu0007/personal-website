import { describe, it, expect, vi, beforeEach } from "vitest";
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

  it("boots the live scene with WebGPU and ticks the counts with it", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    vi.stubGlobal("ResizeObserver", NoResize);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    Object.defineProperty(navigator, "gpu", {
      value: {},
      configurable: true,
    });
    try {
      const ref = renderGraph();
      await vi.waitFor(() =>
        expect(document.querySelector(".merge-plot")).toHaveAttribute(
          "data-live"
        )
      );
      expect(createMergeScene).toHaveBeenCalledWith(
        document.querySelector(".merge-canvas"),
        expect.objectContaining({ graph })
      );
      expect(scene.start).toHaveBeenCalled();
      expect(scene.play).toHaveBeenCalled();

      act(() => counts.listener?.([1, 0], false));
      const [first, second] = document.querySelectorAll("[data-count]");
      expect(first).toHaveTextContent("1");
      expect(second).toHaveTextContent("0");
      act(() => counts.listener?.([1, 1], true));
      expect(first).toHaveTextContent("2");

      act(() => ref.current?.focus(0, 2));
      expect(scene.setFocus).toHaveBeenLastCalledWith(0, 2);
    } finally {
      Reflect.deleteProperty(navigator, "gpu");
    }
  });
});
