import { describe, it, expect } from "vitest";
import {
  MAX_PIXEL_RATIO,
  PIXEL_BUDGET,
  canvasRatio,
  largest,
} from "@/lib/gpu/resolution";

// A phone-sized canvas (the open-source graph on a 390pt-wide iPhone).
const phone = { width: 340, height: 600 };

describe("canvasRatio", () => {
  it("renders phone canvases sharp on high-density screens, lite or not", () => {
    expect(canvasRatio({ dpr: 3, ...phone, lite: true })).toBe(MAX_PIXEL_RATIO);
    expect(canvasRatio({ dpr: 3, ...phone })).toBe(MAX_PIXEL_RATIO);
  });

  it("never renders above the device's own ratio", () => {
    expect(canvasRatio({ dpr: 1, ...phone })).toBe(1);
    expect(canvasRatio({ dpr: 1.5, ...phone })).toBe(1.5);
  });

  it("holds a large canvas to the pixel budget", () => {
    const wide = { width: 1600, height: 900 };
    for (const lite of [false, true]) {
      const ratio = canvasRatio({ dpr: 2, ...wide, lite });
      const pixels = wide.width * ratio * wide.height * ratio;
      expect(pixels).toBeLessThanOrEqual(
        PIXEL_BUDGET[lite ? "lite" : "full"] + 1
      );
      expect(ratio).toBeLessThan(2);
    }
  });

  it("lets the governor scale down, but never below one pixel per CSS pixel", () => {
    expect(canvasRatio({ dpr: 3, ...phone, quality: 0.8 })).toBeCloseTo(1.6);
    expect(canvasRatio({ dpr: 3, ...phone, quality: 0.3 })).toBe(1);
    expect(canvasRatio({ dpr: 1, ...phone, quality: 0.5 })).toBe(1);
  });

  it("only goes under 1× when the canvas alone is past the budget", () => {
    const huge = { width: 3840, height: 2160 };
    const ratio = canvasRatio({ dpr: 1, ...huge, lite: true });
    expect(ratio).toBeLessThan(1);
    expect(canvasRatio({ dpr: 1, ...huge, lite: true, quality: 0.5 })).toBe(
      ratio
    );
  });

  it("survives junk input", () => {
    expect(canvasRatio({ dpr: 0, width: 0, height: 0 })).toBe(1);
    expect(
      canvasRatio({ dpr: Number.NaN, ...phone, quality: Number.NaN })
    ).toBe(1);
  });
});

describe("largest", () => {
  it("picks the view with the biggest area", () => {
    expect(
      largest([
        { width: 300, height: 200 },
        { width: 100, height: 900 },
        { width: 250, height: 250 },
      ])
    ).toEqual({ width: 100, height: 900 });
  });

  it("gives an empty size for no views", () => {
    expect(largest([])).toEqual({ width: 0, height: 0 });
  });
});
