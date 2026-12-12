/**
 * Layout for the /projects screen wall and the card screenshots
 * (`lib/gpu/projectScene.ts`). Plain numbers only, so it's testable and the
 * scene stays a thin GPU layer over it.
 *
 * The wall is a concave arc of screenshot tiles around the camera: rows of
 * tiles on a cylinder, each row drifting at its own speed (alternate rows
 * run the other way), looping round so the seam is always out of view.
 */

/** Each screenshot is stored at this size: 16:10, like the cards. */
export const SHOT_WIDTH = 960;
export const SHOT_HEIGHT = 600;
/** Most screenshots the scene keeps (one texture layer each). */
export const MAX_SHOTS = 24;

/** World units. */
export const WALL = {
  tileWidth: 1.6,
  tileHeight: 1.0,
  gap: 0.2,
  /** Cylinder radius; the camera sits `cameraZ` in front of its axis. */
  radius: 6.5,
  cameraZ: 1.0,
  /** Tiles further round the arc than this (radians) aren't drawn. */
  cull: 1.25,
  /** The rows sit this far above the eye line, so the reflection fits below. */
  lift: 0.35,
} as const;

/** How much taller the arc's visible ends draw than its middle. */
const EDGE_GROWTH = 1.3;

/** How far rows pull apart per unit of whip, world units per row. */
export const ROW_SPREAD = 0.22;
/** The rows' gentle bob: height, and its wavelength along the arc. */
export const BOB = 0.035;
export const BOB_WAVE = 2.3;

/** Drift per row (world units per second, before any scroll whip). */
export const ROW_SPEEDS = [0.34, -0.26, 0.42] as const;

export const pitch = WALL.tileWidth + WALL.gap;

/** Three rows from a wide band, two on a narrow (portrait) one. */
export function wallRows(aspect: number): 2 | 3 {
  return aspect < 1 ? 2 : 3;
}

/**
 * Columns per row: enough to wrap past both culled edges, and a multiple of
 * `count` so the tiles either side of the loop's seam show different
 * projects.
 */
export function wallColumns(count: number): number {
  const needed = Math.ceil((2 * WALL.cull * WALL.radius) / pitch) + 1;
  const n = Math.max(1, Math.min(count, MAX_SHOTS));
  return n * Math.ceil(needed / n);
}

/** How far each row's sequence is shifted, so rows don't line up. */
export function rowStep(count: number): number {
  return count > 2 ? Math.floor(count / 2) : count > 1 ? 1 : 0;
}

/** The screenshot (texture layer) on a tile. */
export function wallLayer(row: number, column: number, count: number): number {
  const n = Math.max(1, Math.min(count, MAX_SHOTS));
  return (column + row * rowStep(n)) % n;
}

/** Height of the rows, top of the first to bottom of the last. */
export function rowsHeight(rows: number): number {
  return rows * WALL.tileHeight + (rows - 1) * WALL.gap;
}

/**
 * The camera's tan(half vertical field of view): the rows (and a little air
 * above them) fit the band's height, and on narrow bands it widens so at
 * least ~2.4 tiles show across.
 */
export function wallFov(aspect: number, rows: number): number {
  const distance = WALL.radius + WALL.cameraZ;
  const top = WALL.lift + rowsHeight(rows) / 2 + 0.25;
  // Tiles toward the ends of the arc are nearer the camera, so they stand
  // taller on screen than the middle ones: leave them room.
  const byHeight = (top * EDGE_GROWTH) / distance;
  const byWidth = (2.4 * pitch) / 2 / distance / Math.max(aspect, 0.2);
  return Math.max(byHeight, byWidth);
}

/** World units per CSS pixel at the middle of the wall, for dragging. */
export function unitsPerPixel(heightPx: number, tanHalfFov: number): number {
  const distance = WALL.radius + WALL.cameraZ;
  return (2 * tanHalfFov * distance) / Math.max(heightPx, 1);
}

/** Page scroll speed (px/s) → the wall's whip, -1..1, easing out. */
export function whipFor(velocity: number): number {
  if (!Number.isFinite(velocity)) return 0;
  return Math.tanh(velocity / 2600);
}

export interface Crop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * The source region that covers a `dw`×`dh` frame (CSS `object-fit: cover`)
 * held to the top, like the cards' `object-top`: screenshots keep their
 * header in view.
 */
export function coverCrop(
  sw: number,
  sh: number,
  dw = SHOT_WIDTH,
  dh = SHOT_HEIGHT
): Crop {
  if (sw <= 0 || sh <= 0) return { sx: 0, sy: 0, sw: 0, sh: 0 };
  const target = dw / dh;
  if (sw / sh > target) {
    const width = sh * target;
    return { sx: (sw - width) / 2, sy: 0, sw: width, sh };
  }
  return { sx: 0, sy: 0, sw, sh: sw / target };
}

/** Where the rows are centred: lower on a two-row (portrait) band. */
export function rowsLift(rows: number): number {
  return WALL.lift + (rows === 2 ? -0.1 : 0);
}

/**
 * A tile's position along the arc (world units, 0 at the middle), looping
 * so it always lies within half a lap of the middle. Same as the shader.
 */
export function tileArc(
  row: number,
  column: number,
  columns: number,
  offset: number
): number {
  const span = columns * pitch;
  const s = column * pitch + offset + row * pitch * 0.5;
  return s - span * Math.floor(s / span + 0.5);
}

/** Height of a row's centre (before the bob). Same as the shader. */
export function rowY(row: number, rows: number, whip: number): number {
  const mid = (rows - 1) / 2;
  return (
    rowsLift(rows) +
    (mid - row) * (WALL.tileHeight + WALL.gap) +
    (mid - row) * Math.abs(whip) * ROW_SPREAD
  );
}

/** The bob at angle `phi` round the arc. Same as the shader. */
export function bob(phi: number, row: number, clock: number): number {
  return Math.sin(phi * BOB_WAVE + clock * 0.6 + row * 1.7) * BOB;
}

export interface WallView {
  aspect: number;
  tanHalfFov: number;
  rows: number;
  columns: number;
  /** Each row's drift offset, world units. */
  offsets: readonly number[];
  whip: number;
  clock: number;
}

export interface TileHit {
  row: number;
  column: number;
  /** row × columns + column: the tile's instance (and hover slot). */
  index: number;
}

/**
 * The tile under a point on the wall canvas (-1..1 each way, y up), or null
 * over a gap, the floor or the culled ends. Casts a ray from the camera onto
 * the cylinder, then finds the row by height and the column by arc
 * position, so exactly one tile can ever answer.
 */
export function hitTile(x: number, y: number, view: WallView): TileHit | null {
  const dx = x * view.tanHalfFov * view.aspect;
  const dy = y * view.tanHalfFov;
  const c = WALL.cameraZ;
  const r = WALL.radius;
  // Ray (dx·t, dy·t, c − t) meets x² + z² = r² on the far side.
  const a = dx * dx + 1;
  const disc = c * c - a * (c * c - r * r);
  if (disc < 0) return null;
  const t = (c + Math.sqrt(disc)) / a;
  const phi = Math.atan2(dx * t, t - c);
  if (Math.abs(phi) > WALL.cull) return null;
  const s = phi * r;
  const height = dy * t;
  const columns = Math.max(1, view.columns);
  for (let row = 0; row < view.rows; row += 1) {
    const offset = view.offsets[row] ?? 0;
    const near = Math.round((s - offset - row * pitch * 0.5) / pitch);
    for (const k of [near - 1, near, near + 1]) {
      const column = ((k % columns) + columns) % columns;
      const arc = tileArc(row, column, columns, offset);
      if (Math.abs(arc - s) > WALL.tileWidth / 2) continue;
      const centre =
        rowY(row, view.rows, view.whip) + bob(arc / r, row, view.clock);
      if (Math.abs(height - centre) > WALL.tileHeight / 2) continue;
      return { row, column, index: row * columns + column };
    }
  }
  return null;
}
