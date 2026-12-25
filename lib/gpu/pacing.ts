/**
 * How often a scene that never stands still needs drawing.
 *
 * While something answers the visitor (a scroll, a hover, a click, the
 * reveal) every screen refresh counts. Once only slow background motion is
 * left, ~30fps looks the same and halves the GPU work, or quarters it on a
 * 120Hz screen.
 */

/**
 * Shortest gap between two calm frames, ms. A frame can only land on a
 * screen refresh, so this sits under 1000/30 to pick the nearest whole
 * number of refreshes: 33ms at 60 and 120Hz, 27ms at 75Hz.
 */
const CALM_GAP_MS = 26;

/** Whether the refresh at `now` is worth drawing (`last`: 0 before any). */
export function shouldDraw(now: number, last: number, calm: boolean): boolean {
  return !calm || last === 0 || now - last >= CALM_GAP_MS;
}
