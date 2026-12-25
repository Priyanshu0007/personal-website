import { describe, it, expect } from "vitest";
import { shouldDraw } from "@/lib/gpu/pacing";

/** Frames drawn in one second by a screen refreshing at `hz`. */
function framesPerSecond(hz: number, calm: boolean) {
  let last = 0;
  let drawn = 0;
  for (let i = 1; i <= hz; i += 1) {
    const now = 1000 + (i * 1000) / hz;
    if (!shouldDraw(now, last, calm)) continue;
    last = now;
    drawn += 1;
  }
  return drawn;
}

describe("shouldDraw", () => {
  it.each([60, 75, 90, 120, 144])(
    "draws every frame of a %iHz screen while something moves",
    (hz) => {
      expect(framesPerSecond(hz, false)).toBe(hz);
    }
  );

  it.each([60, 75, 90, 120, 144])(
    "settles near 30fps on a %iHz screen once calm",
    (hz) => {
      const fps = framesPerSecond(hz, true);
      expect(fps).toBeGreaterThanOrEqual(30);
      expect(fps).toBeLessThanOrEqual(38);
    }
  );

  it("always draws the first frame", () => {
    expect(shouldDraw(5, 0, true)).toBe(true);
  });

  it("draws at once when the calm ends", () => {
    expect(shouldDraw(1016, 1000, true)).toBe(false);
    expect(shouldDraw(1016, 1000, false)).toBe(true);
  });
});
