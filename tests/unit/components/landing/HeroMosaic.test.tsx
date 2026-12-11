import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import HeroMosaic from "@/components/landing/HeroMosaic";
import { markIntroDone, resetIntroSignals, whenHeroReady } from "@/lib/intro";
import { NARROW, WIDE } from "@/lib/gpu/mosaicLayout";

const gpu = vi.hoisted(() => ({
  field: {
    firstFrame: Promise.resolve(),
    count: 100,
    resize: vi.fn(),
    setPointer: vi.fn(),
    setPalette: vi.fn(),
    poke: vi.fn(),
    reveal: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    destroy: vi.fn(),
  },
  create: vi.fn(),
}));

vi.mock("@/lib/gpu/mosaicField", () => ({
  createMosaicField: gpu.create,
}));

beforeEach(() => {
  resetIntroSignals();
  gpu.create.mockResolvedValue(gpu.field);
  // A phone: the narrow layout, motion allowed.
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );
});

describe("<HeroMosaic />", () => {
  it("server-renders a decorative SVG mosaic for both layouts", () => {
    const { container } = render(<HeroMosaic />);
    const stage = container.querySelector(".mosaic");
    expect(stage).toHaveAttribute("aria-hidden", "true");

    const filled = (tiles: typeof WIDE.tiles) =>
      tiles.filter((t) => t.shape !== "empty").length;
    expect(container.querySelectorAll(".mosaic-still-wide path")).toHaveLength(
      filled(WIDE.tiles)
    );
    expect(
      container.querySelectorAll(".mosaic-still-narrow path")
    ).toHaveLength(filled(NARROW.tiles));
    expect(container.querySelector("canvas.mosaic-canvas")).toBeInTheDocument();
    expect(container.querySelector(".mosaic-logo svg")).toBeInTheDocument();
  });

  it("without WebGPU keeps the still picture and releases the loader", async () => {
    render(<HeroMosaic />);
    await expect(whenHeroReady()).resolves.toBeUndefined();
    expect(gpu.create).not.toHaveBeenCalled();
  });

  describe("with WebGPU", () => {
    beforeEach(() => {
      Object.defineProperty(navigator, "gpu", {
        value: {},
        configurable: true,
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(navigator, "gpu");
    });

    it("goes live after the first frame and reveals once the intro is done", async () => {
      const { container } = render(<HeroMosaic />);
      await waitFor(() =>
        expect(container.querySelector(".mosaic")).toHaveAttribute("data-live")
      );
      expect(gpu.create).toHaveBeenCalledWith(
        container.querySelector("canvas"),
        expect.objectContaining({ layout: NARROW })
      );
      expect(gpu.field.start).toHaveBeenCalled();
      await expect(whenHeroReady()).resolves.toBeUndefined();
      expect(gpu.field.reveal).not.toHaveBeenCalled();

      await act(async () => markIntroDone());
      await waitFor(() => expect(gpu.field.reveal).toHaveBeenCalled());
    });

    it("pokes the tile under a press and tears the field down on unmount", async () => {
      const { container, unmount } = render(<HeroMosaic />);
      await waitFor(() =>
        expect(container.querySelector(".mosaic")).toHaveAttribute("data-live")
      );
      fireEvent.pointerDown(container.querySelector(".mosaic") as Element, {
        clientX: 0,
        clientY: 0,
      });
      expect(gpu.field.poke).toHaveBeenCalled();

      unmount();
      expect(gpu.field.destroy).toHaveBeenCalled();
    });

    it("falls back to the still picture when the GPU refuses", async () => {
      gpu.create.mockRejectedValueOnce(new Error("no adapter"));
      const { container } = render(<HeroMosaic />);
      await expect(whenHeroReady()).resolves.toBeUndefined();
      expect(container.querySelector(".mosaic")).not.toHaveAttribute(
        "data-live"
      );
    });
  });
});
