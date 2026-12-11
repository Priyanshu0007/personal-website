/**
 * The hero mosaic: a band of square tiles, each holding one flat geometric
 * shape in a pastel tone. The server-rendered SVG and the WebGPU particle
 * field both read this file, so the still picture and the live one match.
 *
 * Tile space: x grows right, y grows down, one tile is 1×1.
 */

export const SHAPES = [
  "empty",
  "square",
  "circle",
  "triangle",
  "quarter",
  "arch",
  "diamond",
] as const;
export type Shape = (typeof SHAPES)[number];

export const TONES = [
  "sky",
  "sage",
  "apricot",
  "lime",
  "coral",
  "steel",
] as const;
export type Tone = (typeof TONES)[number];

export interface Tile {
  shape: Shape;
  /** Quarter turns clockwise. */
  rot: 0 | 1 | 2 | 3;
  tone: Tone;
}

export interface MosaicLayout {
  cols: number;
  rows: number;
  /** Index of the tile that holds the PG mark; it never morphs. */
  logo: number;
  tiles: Tile[];
}

const t = (shape: Shape, tone: Tone, rot: Tile["rot"] = 0): Tile => ({
  shape,
  tone,
  rot,
});
const __ = t("empty", "sky");

/** 11×3 band for tablets and up. */
export const WIDE: MosaicLayout = {
  cols: 11,
  rows: 3,
  logo: 16,
  // prettier-ignore
  tiles: [
    t("square", "sky"), t("triangle", "sage", 3), t("quarter", "apricot", 1), __, t("square", "lime"), t("square", "sage"), t("square", "lime"), t("diamond", "coral"), t("circle", "apricot"), t("square", "lime"), t("triangle", "lime", 2),
    t("square", "sage"), t("circle", "lime"), t("square", "sage"), t("triangle", "coral", 2), t("square", "sky"), t("circle", "coral"), t("square", "sky"), t("circle", "sage"), __, t("arch", "sage", 2), t("square", "lime"),
    t("square", "lime"), __, __, t("triangle", "coral"), t("square", "coral"), t("quarter", "sage", 0), t("square", "lime"), __, t("square", "sky"), __, t("square", "lime"),
  ],
};

/** 6×4 block for phones. */
export const NARROW: MosaicLayout = {
  cols: 6,
  rows: 4,
  logo: 8,
  // prettier-ignore
  tiles: [
    t("square", "sky"), t("triangle", "sage", 3), t("quarter", "apricot", 1), t("square", "lime"), t("diamond", "coral"), t("circle", "apricot"),
    t("circle", "lime"), t("square", "sage"), t("circle", "coral"), t("square", "sky"), __, t("arch", "sage", 2),
    __, t("triangle", "coral", 2), t("square", "sky"), t("circle", "sage"), t("square", "lime"), t("square", "lime"),
    t("square", "lime"), __, t("quarter", "sage"), t("square", "coral"), __, t("triangle", "lime", 2),
  ],
};

/** SVG path for a shape in the unit square (y down). */
export function shapePath(shape: Shape): string | null {
  switch (shape) {
    case "empty":
      return null;
    case "square":
      return "M0 0H1V1H0Z";
    case "circle":
      return "M0 .5A.5 .5 0 1 1 1 .5A.5 .5 0 1 1 0 .5Z";
    case "triangle":
      return "M0 0L1 1H0Z";
    case "quarter":
      return "M0 1V0A1 1 0 0 1 1 1Z";
    case "arch":
      return "M0 1V.5A.5 .5 0 0 1 1 .5V1Z";
    case "diamond":
      return "M.5 0L1 .5L.5 1L0 .5Z";
  }
}

/** Picks a fresh tile for the morph loop; about one in five comes up empty. */
export function randomTile(random: () => number = Math.random): Tile {
  const pick = <T>(list: readonly T[]): T =>
    list[Math.floor(random() * list.length)] as T;
  if (random() < 0.2) return __;
  return {
    shape: pick(SHAPES.slice(1)),
    tone: pick(TONES),
    rot: pick([0, 1, 2, 3] as const),
  };
}
