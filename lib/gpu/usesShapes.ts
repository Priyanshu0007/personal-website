/**
 * The /uses board's layout and shapes. The stage is a pegboard: a grid of
 * tiles over the world colour, and a shape is the set of tiles raised to
 * draw it. Shapes come from pictures (the page's wordmark, a Lucide icon)
 * rasterised into an alpha mask, then read at each tile.
 *
 * `boardLayout` and `coverage` are pure; the raster helpers need a DOM.
 */

/** Side of the square the pictures are rasterised into. */
export const SHAPE_RASTER = 200;
/** Most tiles a board holds; bigger stages get bigger tiles. */
export const MAX_TILES = 4800;

export interface Board {
  cols: number;
  rows: number;
  /** Tile pitch, CSS px. */
  cell: number;
  /** Centre of the first tile, CSS px. */
  x0: number;
  y0: number;
  /** The square the shapes are drawn in: centre and side, CSS px. */
  cx: number;
  cy: number;
  side: number;
}

/** A stage this much wider than tall is the phone strip. */
export const STRIP_ASPECT = 1.6;

/**
 * The grid for a stage of `width` × `height` CSS px. A tall stage keeps
 * room at the top for its tag and at the bottom for its title; a wide one
 * (the sticky strip on phones) draws the shape on its right, beside the
 * title and dial, with finer pegs so a small icon still reads.
 */
export function boardLayout(
  width: number,
  height: number,
  maxTiles = MAX_TILES
): Board {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const strip = w / h >= STRIP_ASPECT;
  let cx: number;
  let cy: number;
  let side: number;
  let minCell: number;
  if (strip) {
    const pad = Math.min(14, h * 0.1);
    side = Math.max(1, Math.min(h - pad * 2, w * 0.34));
    cx = w - pad - side / 2;
    cy = h / 2;
    // About 16 pegs across the shape.
    minCell = Math.max(6, side / 16);
  } else {
    const top = Math.min(64, h * 0.1);
    const foot = Math.min(176, h * 0.3);
    const room = Math.max(1, h - top - foot);
    side = Math.min(w * 0.76, room * 0.9);
    cx = w / 2;
    cy = top + room / 2;
    minCell = w < 480 ? 13 : 16;
  }
  const cell = Math.max(minCell, Math.sqrt((w * h) / maxTiles));
  const cols = Math.max(1, Math.floor(w / cell));
  const rows = Math.max(1, Math.floor(h / cell));
  return {
    cols,
    rows,
    cell,
    x0: (w - cols * cell) / 2 + cell / 2,
    y0: (h - rows * cell) / 2 + cell / 2,
    cx,
    cy,
    side,
  };
}

/**
 * Which tiles a picture raises: 1 for a tile that the picture covers for at
 * least a third of its 3 × 3 samples, else 0. `mask` is `size` × `size`
 * alpha bytes, drawn into the board's shape square.
 */
export function coverage(
  mask: ArrayLike<number>,
  size: number,
  board: Board
): Float32Array {
  const out = new Float32Array(board.cols * board.rows);
  const scale = size / board.side;
  const left = board.cx - board.side / 2;
  const top = board.cy - board.side / 2;
  const reach = board.cell * 0.3;
  for (let row = 0; row < board.rows; row++) {
    for (let col = 0; col < board.cols; col++) {
      const x = board.x0 + col * board.cell;
      const y = board.y0 + row * board.cell;
      let hits = 0;
      for (let sy = -1; sy <= 1; sy++) {
        for (let sx = -1; sx <= 1; sx++) {
          const mx = Math.floor((x + sx * reach - left) * scale);
          const my = Math.floor((y + sy * reach - top) * scale);
          if (mx < 0 || my < 0 || mx >= size || my >= size) continue;
          if ((mask[my * size + mx] ?? 0) >= 128) hits++;
        }
      }
      out[row * board.cols + col] = hits >= 3 ? 1 : 0;
    }
  }
  return out;
}

// --- Browser-only rasterising ------------------------------------------------

function alphaOf(context: CanvasRenderingContext2D, size: number) {
  const rgba = context.getImageData(0, 0, size, size).data;
  const alpha = new Uint8ClampedArray(size * size);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3] ?? 0;
  return alpha;
}

function canvas2d(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("2D canvas unavailable");
  return context;
}

/** An inline SVG (a Lucide icon) → its alpha mask, strokes thickened a bit. */
export async function rasterSvg(
  svg: SVGSVGElement,
  size = SHAPE_RASTER
): Promise<Uint8ClampedArray> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(size));
  copy.setAttribute("height", String(size));
  copy.setAttribute("stroke", "#fff");
  copy.setAttribute("stroke-width", "2.6");
  copy.removeAttribute("class");
  const markup = new XMLSerializer().serializeToString(copy);
  const image = new Image(size, size);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await image.decode();
  const context = canvas2d(size);
  // Inset a little so thick strokes at the edge aren't clipped.
  const pad = size * 0.06;
  context.drawImage(image, pad, pad, size - pad * 2, size - pad * 2);
  return alphaOf(context, size);
}
