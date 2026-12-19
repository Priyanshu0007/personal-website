/**
 * How many device pixels a WebGPU canvas gets per CSS pixel.
 *
 * Capping by device pixel ratio alone (the old way) starved phones: a 3×
 * iPhone was held to 1×, and the governors scaled that down again, so the
 * browser stretched every canvas pixel over 9–25 screen pixels and the
 * scenes looked pixelated. Phones have small canvases, though, so the cost
 * that matters is the total pixel count, not the ratio. Here the ratio is
 * bounded by a pixel budget instead: a phone canvas gets ~2×, and a big
 * desktop canvas stays around today's 1.5×.
 */

/** Past 2×, shader edges look no sharper and the cost keeps climbing. */
export const MAX_PIXEL_RATIO = 2;

/** Backing-store pixels one canvas may use. */
export const PIXEL_BUDGET = {
  full: 2_600_000,
  /** Touch, low-memory or few-core devices. */
  lite: 1_400_000,
} as const;

export interface CanvasRatioInput {
  /** `window.devicePixelRatio`. */
  dpr: number;
  /** The canvas's CSS size. */
  width: number;
  height: number;
  lite?: boolean;
  /** The governor's resolution scale, 0–1. */
  quality?: number;
}

export function canvasRatio({
  dpr,
  width,
  height,
  lite = false,
  quality = 1,
}: CanvasRatioInput): number {
  const device = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const area = Math.max(1, width) * Math.max(1, height);
  const fits = Math.sqrt(PIXEL_BUDGET[lite ? "lite" : "full"] / area);
  const sharp = Math.min(device, MAX_PIXEL_RATIO, fits);
  // A slow GPU may trade sharpness for frame rate, but never below one
  // canvas pixel per CSS pixel: under that, edges turn into blocks.
  const floor = Math.min(1, sharp);
  const scale = Number.isFinite(quality) ? Math.min(1, quality) : 1;
  return Math.max(floor, sharp * scale);
}

/**
 * The biggest of several canvases that share one ratio, so the budget
 * holds for each of them.
 */
export function largest(views: readonly { width: number; height: number }[]): {
  width: number;
  height: number;
} {
  let best = { width: 0, height: 0 };
  for (const { width, height } of views) {
    if (width * height > best.width * best.height) best = { width, height };
  }
  return best;
}
