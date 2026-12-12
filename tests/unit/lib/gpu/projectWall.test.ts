import { describe, it, expect } from "vitest";
import {
  MAX_SHOTS,
  SHOT_HEIGHT,
  SHOT_WIDTH,
  WALL,
  bob,
  coverCrop,
  hitTile,
  pitch,
  rowStep,
  rowY,
  rowsHeight,
  tileArc,
  unitsPerPixel,
  wallColumns,
  wallFov,
  wallLayer,
  wallRows,
  whipFor,
} from "@/lib/gpu/projectWall";

describe("wallColumns", () => {
  it("wraps past both culled ends of the arc", () => {
    for (const count of [1, 2, 5, 7, MAX_SHOTS]) {
      const span = wallColumns(count) * pitch;
      expect(span).toBeGreaterThan(2 * WALL.cull * WALL.radius);
    }
  });

  it("is a multiple of the shot count, so the seam never repeats a shot", () => {
    for (const count of [2, 3, 5, 7, 11, 24]) {
      const columns = wallColumns(count);
      expect(columns % count).toBe(0);
      for (let row = 0; row < 3; row += 1) {
        expect(wallLayer(row, columns - 1, count)).not.toBe(
          wallLayer(row, 0, count)
        );
      }
    }
  });

  it("caps at MAX_SHOTS screenshots", () => {
    expect(wallColumns(100)).toBe(wallColumns(MAX_SHOTS));
  });
});

describe("wallLayer", () => {
  it("cycles every shot along a row", () => {
    const row = Array.from({ length: 5 }, (_, c) => wallLayer(0, c, 5));
    expect([...row].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("shifts each row so rows don't line up", () => {
    expect(rowStep(5)).toBe(2);
    expect(wallLayer(1, 0, 5)).toBe(2);
    expect(wallLayer(1, 0, 5)).not.toBe(wallLayer(0, 0, 5));
    expect(rowStep(2)).toBe(1);
    expect(rowStep(1)).toBe(0);
    expect(wallLayer(2, 3, 1)).toBe(0);
  });
});

describe("camera fit", () => {
  it("uses two rows on a portrait band and three otherwise", () => {
    expect(wallRows(0.7)).toBe(2);
    expect(wallRows(2.6)).toBe(3);
  });

  it("fits the rows in height on wide bands, widens on narrow ones", () => {
    const wide = wallFov(2.8, 3);
    const distance = WALL.radius + WALL.cameraZ;
    expect(wide * distance).toBeGreaterThan(WALL.lift + rowsHeight(3) / 2);
    const narrow = wallFov(0.5, 2);
    // At least ~2.4 tiles across a narrow band.
    expect(2 * narrow * 0.5 * distance).toBeGreaterThanOrEqual(
      2.4 * pitch - 1e-9
    );
  });

  it("converts drag pixels to wall units", () => {
    const tan = wallFov(2, 3);
    const units = unitsPerPixel(500, tan);
    expect(units * 500).toBeCloseTo(2 * tan * (WALL.radius + WALL.cameraZ));
    expect(unitsPerPixel(0, tan)).toBeGreaterThan(0);
  });
});

describe("whipFor", () => {
  it("eases scroll speed into -1..1, keeping the sign", () => {
    expect(whipFor(0)).toBe(0);
    expect(whipFor(2600)).toBeCloseTo(Math.tanh(1));
    expect(whipFor(-50_000)).toBeCloseTo(-1);
    expect(whipFor(Number.NaN)).toBe(0);
  });
});

describe("coverCrop", () => {
  it("crops a wide image to the middle", () => {
    expect(coverCrop(2000, 600)).toEqual({ sx: 520, sy: 0, sw: 960, sh: 600 });
  });

  it("keeps the top of a tall image, like object-top", () => {
    const crop = coverCrop(1200, 3000);
    expect(crop).toEqual({ sx: 0, sy: 0, sw: 1200, sh: 750 });
    expect(crop.sw / crop.sh).toBeCloseTo(SHOT_WIDTH / SHOT_HEIGHT);
  });

  it("returns an empty crop for an empty image", () => {
    expect(coverCrop(0, 10)).toEqual({ sx: 0, sy: 0, sw: 0, sh: 0 });
  });
});

describe("hitTile", () => {
  const aspect = 2.5;
  const view = (offsets = [0, 0, 0]) => ({
    aspect,
    tanHalfFov: wallFov(aspect, 3),
    rows: 3,
    columns: 10,
    offsets,
    whip: 0,
    clock: 0,
  });

  /** A world point on the wall → the canvas point the camera sees it at. */
  function seen(arc: number, height: number) {
    const phi = arc / WALL.radius;
    const x = Math.sin(phi) * WALL.radius;
    const depth = WALL.cameraZ + Math.cos(phi) * WALL.radius;
    const tan = wallFov(aspect, 3);
    return { x: x / depth / (tan * aspect), y: height / depth / tan };
  }
  const centreOf = (row: number, column: number, offsets = [0, 0, 0]) => {
    const arc = tileArc(row, column, 10, offsets[row]!);
    return seen(arc, rowY(row, 3, 0) + bob(arc / WALL.radius, row, 0));
  };

  it("finds exactly the tile under the point", () => {
    for (const [row, column] of [
      [0, 0],
      [1, 0],
      [2, 9],
      [1, 2],
    ] as const) {
      const p = centreOf(row, column);
      expect(hitTile(p.x, p.y, view())).toEqual({
        row,
        column,
        index: row * 10 + column,
      });
    }
  });

  it("answers nothing over the gap between two tiles", () => {
    // Row 1 is staggered half a pitch: its tiles sit at ±0.9, the gap at 0.
    const p = seen(0, rowY(1, 3, 0) + bob(0, 1, 0));
    expect(hitTile(p.x, p.y, view())).toBeNull();
  });

  it("answers nothing between rows, on the floor or past the ends", () => {
    const between = seen(0.9, (rowY(0, 3, 0) + rowY(1, 3, 0)) / 2);
    expect(hitTile(between.x, between.y, view())).toBeNull();
    expect(hitTile(0, -0.97, view())).toBeNull();
    const pastEnd = seen((WALL.cull + 0.05) * WALL.radius, rowY(1, 3, 0));
    expect(hitTile(pastEnd.x, pastEnd.y, view())).toBeNull();
  });

  it("follows the drift, across the loop's seam", () => {
    const p = centreOf(1, 0);
    // One pitch of drift brings column 9 round into column 0's place.
    expect(hitTile(p.x, p.y, view([0, pitch, 0]))?.column).toBe(9);
    expect(hitTile(p.x, p.y, view([0, -pitch, 0]))?.column).toBe(1);
  });
});
