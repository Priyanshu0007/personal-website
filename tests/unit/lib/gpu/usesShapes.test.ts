import { describe, it, expect } from "vitest";
import {
  MAX_TILES,
  STRIP_ASPECT,
  boardLayout,
  coverage,
} from "@/lib/gpu/usesShapes";

/** A `size`² mask with the rectangle [x0, x1) × [y0, y1) filled. */
function mask(size: number, x0: number, y0: number, x1: number, y1: number) {
  const alpha = new Uint8Array(size * size);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) alpha[y * size + x] = 255;
  }
  return alpha;
}

describe("boardLayout", () => {
  it("fills the stage with whole tiles, centred", () => {
    const board = boardLayout(540, 760);
    expect(board.cell).toBe(16);
    expect(board.cols).toBe(33);
    expect(board.rows).toBe(47);
    expect(board.x0).toBeCloseTo((540 - 33 * 16) / 2 + 8);
    expect(board.y0).toBeCloseTo((760 - 47 * 16) / 2 + 8);
  });

  it("uses smaller tiles on a phone-sized stage", () => {
    expect(boardLayout(360, 450).cell).toBe(13);
  });

  it("grows the tiles rather than going past the tile budget", () => {
    const board = boardLayout(2400, 1600);
    expect(board.cols * board.rows).toBeLessThanOrEqual(MAX_TILES);
    expect(boardLayout(2400, 1600, 1000).cell).toBeGreaterThan(board.cell);
  });

  it("keeps the shape square clear of the title at the bottom", () => {
    const board = boardLayout(540, 760);
    expect(board.cx).toBe(270);
    expect(board.side).toBeLessThanOrEqual(540 * 0.76);
    expect(board.cy + board.side / 2).toBeLessThanOrEqual(760 - 176);
  });
  it("draws the shape on the right of a phone strip, in finer pegs", () => {
    const width = 358;
    const height = 152;
    expect(width / height).toBeGreaterThanOrEqual(STRIP_ASPECT);
    const board = boardLayout(width, height);
    // Clear of the title and dial on the left 62% (`.uses-hud` on phones).
    expect(board.cx - board.side / 2).toBeGreaterThanOrEqual(width * 0.62);
    expect(board.cx + board.side / 2).toBeLessThanOrEqual(width);
    expect(board.cy).toBe(height / 2);
    expect(board.side).toBeLessThanOrEqual(height);
    // About 16 pegs across the shape.
    expect(board.side / board.cell).toBeGreaterThan(14);
    expect(board.cell).toBeGreaterThanOrEqual(6);
  });
});

describe("coverage", () => {
  it("raises exactly the tiles a picture covers", () => {
    const board = boardLayout(540, 760);
    // The left half of the picture.
    const raised = coverage(mask(100, 0, 0, 50, 100), 100, board);
    expect(raised).toHaveLength(board.cols * board.rows);

    for (let row = 0; row < board.rows; row++) {
      for (let col = 0; col < board.cols; col++) {
        const x = board.x0 + col * board.cell;
        const y = board.y0 + row * board.cell;
        const inside =
          x > board.cx - board.side / 2 + board.cell &&
          x < board.cx - board.cell &&
          y > board.cy - board.side / 2 + board.cell &&
          y < board.cy + board.side / 2 - board.cell;
        const outside =
          x > board.cx + board.cell ||
          y < board.cy - board.side / 2 - board.cell ||
          y > board.cy + board.side / 2 + board.cell;
        const value = raised[row * board.cols + col];
        if (inside) expect(value).toBe(1);
        if (outside) expect(value).toBe(0);
      }
    }
  });

  it("raises nothing for an empty picture", () => {
    const raised = coverage(new Uint8Array(64 * 64), 64, boardLayout(300, 400));
    expect(raised.every((v) => v === 0)).toBe(true);
  });
});
