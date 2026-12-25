import { describe, it, expect } from "vitest";
import {
  MAX_PIXEL_RATIO,
  PIXEL_BUDGET,
  HERO_LIMITS,
  canvasRatio,
  heroRatio,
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

describe("heroRatio", () => {
  const laptop = { width: 1512, height: 860 };
  const pixels = (view: { width: number; height: number }, ratio: number) =>
    view.width * ratio * view.height * ratio;

  it("keeps laptop and full HD windows as sharp as the cap allows", () => {
    expect(heroRatio({ dpr: 2, ...laptop })).toBe(HERO_LIMITS.full.ratio);
    expect(heroRatio({ dpr: 1, width: 1920, height: 1080 })).toBe(1);
  });

  it("holds a large high-density window to the pixel budget", () => {
    const big = { width: 2560, height: 1440 };
    const ratio = heroRatio({ dpr: 2, ...big });
    expect(ratio).toBeLessThan(HERO_LIMITS.full.ratio);
    expect(pixels(big, ratio)).toBeLessThanOrEqual(HERO_LIMITS.full.pixels + 1);
  });

  it("never drops under one canvas pixel per CSS pixel", () => {
    const wall = { width: 5120, height: 2880 };
    expect(heroRatio({ dpr: 1, ...wall })).toBe(1);
    expect(heroRatio({ dpr: 2, ...wall })).toBe(1);
    // A zoomed-out page has fewer device pixels than CSS pixels.
    expect(heroRatio({ dpr: 0.5, ...wall })).toBe(0.5);
  });

  it("draws fewer pixels on lite devices, phones included", () => {
    expect(heroRatio({ dpr: 3, width: 390, height: 844, lite: true })).toBe(
      HERO_LIMITS.lite.ratio
    );
    const tablet = { width: 1366, height: 1024 };
    expect(
      pixels(tablet, heroRatio({ dpr: 2, ...tablet, lite: true }))
    ).toBeLessThanOrEqual(HERO_LIMITS.lite.pixels + 1);
  });

  it("survives junk input", () => {
    expect(heroRatio({ dpr: Number.NaN, width: 0, height: 0 })).toBe(1);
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
