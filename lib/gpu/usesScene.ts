/**
 * The /uses stage, drawn with TypeGPU (WebGPU): a pegboard in the Glacier
 * world. A grid of pegs sits flush on the world colour as small dots; the
 * pegs under the current shape (a toolbox, then one Lucide icon per
 * shelf) rise into tiles in the accent (indigo) on a deeper side, with a
 * soft shadow in the world shade, like a block on the hero's board.
 *
 * A morph travels out from the middle: each peg switches on a delay set by
 * its distance, on a spring with a little give. A peg that rises starts
 * pale and deepens to the accent as it settles. The pointer lifts the pegs near it a
 * little and a tap sends a small ripple. Once everything has settled the
 * board stops drawing until something moves.
 *
 * One instanced draw (one quad per peg); heights are eased on the CPU and
 * written each moving frame. Colours come from the CSS palette and follow
 * the theme. Reduced motion: shapes snap in as one frame.
 *
 * Shaders are WGSL bodies (no `unplugin-typegpu`: no Turbopack support).
 * WGSL reserves many everyday words (`target`, `active`, `filter`, …): keep
 * them out of names here. Browser-only: import it dynamically.
 */
import { tgpu, d } from "typegpu";

import type { ScenePalette } from "@/lib/gpu/palette";
import { canvasRatio } from "@/lib/gpu/resolution";
import {
  MAX_TILES,
  boardLayout,
  coverage,
  type Board,
} from "@/lib/gpu/usesShapes";

export interface UsesSceneOptions {
  /** One alpha mask per shape, `maskSize` × `maskSize`. */
  masks: readonly ArrayLike<number>[];
  maskSize: number;
  palette: ScenePalette;
  /** Touch or weak device: fewer, larger pegs and a lower resolution. */
  lite?: boolean;
  /** Reduced motion: shapes snap in, no pointer response. */
  still?: boolean;
}

export interface UsesScene {
  /** Resolves once the first frame has been drawn. */
  readonly firstFrame: Promise<void>;
  /** Re-reads the canvas' layout size (CSS px) and lays the board out. */
  resize(dpr: number): void;
  /** Raises shape `index`. */
  morph(index: number): void;
  /** Pointer over the canvas in its CSS px, or null when off it. */
  setPointer(point: { x: number; y: number } | null): void;
  /** A ripple from a point in CSS px. */
  tap(x: number, y: number): void;
  setPalette(palette: ScenePalette): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

/** All vec4f, so the WGSL layout has no padding: 6 × 4 floats. */
const Uniforms = d.struct({
  /** columns, rows, pitch (canvas px), canvas px per CSS px */
  grid: d.vec4f,
  /** first peg centre x, y (canvas px), canvas w, h */
  origin: d.vec4f,
  world: d.vec4f,
  clay: d.vec4f,
  shade: d.vec4f,
  accent: d.vec4f,
});
const UNIFORM_FLOATS = 24;

const blendOver = {
  color: {
    srcFactor: "one",
    dstFactor: "one-minus-src-alpha",
    operation: "add",
  },
  alpha: {
    srcFactor: "one",
    dstFactor: "one-minus-src-alpha",
    operation: "add",
  },
} as const;

/** Spring of a peg's height: stiff enough to read, a little give. */
const STIFFNESS = 120;
const DAMPING = 2 * 0.72 * Math.sqrt(STIFFNESS);
/** Seconds for a morph's wave to reach the board's corners. */
const WAVE_SECONDS = 0.75;

export async function createUsesScene(
  canvas: HTMLCanvasElement,
  options: UsesSceneOptions
): Promise<UsesScene> {
  const still = Boolean(options.still);
  const maxTiles = options.lite ? 3000 : MAX_TILES;

  const root = await tgpu.init();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const context = root.configureContext({ canvas, alphaMode: "opaque" });

  const uniformBuffer = root.createBuffer(Uniforms).$usage("uniform");
  const board = uniformBuffer.as("uniform");
  const uniformFloats = new Float32Array(UNIFORM_FLOATS);

  // Per peg: height (0 flush … 1 raised), accent 0..1.
  const pegBuffer = root
    .createBuffer(d.arrayOf(d.vec2f, maxTiles))
    .$usage("storage");
  const pegs = pegBuffer.as("readonly");

  const sdBox = tgpu.fn([d.vec2f, d.vec2f, d.f32], d.f32)`(p, b, r) {
  let q = abs(p) - b + vec2f(r);
  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;
}`;

  const vertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex, iid: d.builtin.instanceIndex },
      out: {
        pos: d.builtin.position,
        centre: d.vec2f,
        lift: d.f32,
        glow: d.f32,
      },
    })(
      /* wgsl */ `{
  let cols = u32(board.grid.x);
  let pitch = board.grid.z;
  let col = f32(in.iid % cols);
  let row = f32(in.iid / cols);
  let centre = board.origin.xy + vec2f(col, row) * pitch;
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  // Room for the raised face above and the shadow below-right.
  let at = centre + corners[in.vid] * pitch * 0.85;
  let size = max(board.origin.zw, vec2f(1.0));
  var result: Out;
  result.pos = vec4f(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
  result.centre = centre;
  let peg = pegs[in.iid];
  result.lift = peg.x;
  result.glow = peg.y;
  return result;
}`
    )
    .$uses({ board, pegs });

  const fragment = tgpu
    .fragmentFn({
      in: {
        pos: d.builtin.position,
        centre: d.vec2f,
        lift: d.f32,
        glow: d.f32,
      },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  let pitch = board.grid.z;
  let aa = max(board.grid.w, 0.5);
  let h = clamp(in.lift, 0.0, 1.5);
  let rise = smoothstep(0.0, 0.4, h);
  let p = in.pos.xy - in.centre;

  // Flush: a small dot. Raised: a rounded tile on a short side.
  let half = mix(0.075, 0.36, rise) * pitch;
  let corner = mix(half, 0.12 * pitch, rise);
  let up = h * 0.2 * pitch;

  let shadowAt = p - vec2f(0.1, 0.16) * pitch * h;
  let shadowD = sdBox(shadowAt, vec2f(half), corner);
  let shadow = (1.0 - smoothstep(-0.05 * pitch, 0.14 * pitch, shadowD)) * 0.2 * rise;

  let sideD = sdBox(p + vec2f(0.0, up * 0.5), vec2f(half, half + up * 0.5), corner);
  let side = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, sideD)) * rise;

  let topD = sdBox(p + vec2f(0.0, up), vec2f(half), corner);
  let top = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, topD);

  // Raised tiles are the accent, on a deeper side; a tile that has just
  // risen starts paler and deepens as it settles.
  let accent = board.accent.rgb;
  let shade = board.shade.rgb;
  let sideColour = accent * 0.58;
  let face = mix(accent, board.clay.rgb, clamp(in.glow, 0.0, 1.0) * 0.45);
  // A flush peg is a quiet dot in the shade; it takes the face as it rises.
  let topColour = mix(shade, face, rise);
  let topAlpha = top * mix(0.32, 1.0, rise);

  // Layer over, premultiplied: shadow, side, top.
  var col = shade * shadow;
  var alpha = shadow;
  col = sideColour * side + col * (1.0 - side);
  alpha = side + alpha * (1.0 - side);
  col = topColour * topAlpha + col * (1.0 - topAlpha);
  alpha = topAlpha + alpha * (1.0 - topAlpha);
  return vec4f(col, alpha);
}`
    )
    .$uses({ board, sdBox });

  const pipeline = root.createRenderPipeline({
    vertex,
    fragment,
    targets: { format, blend: blendOver },
  });
  await pipeline.initAsync();

  // --- State ----------------------------------------------------------------
  let palette = options.palette;
  let dpr = 1;
  let cssWidth = 0;
  let cssHeight = 0;
  let layout: Board = boardLayout(1, 1, maxTiles);
  let tiles = 0;
  /** Each shape's raised pegs for the current layout. */
  let shapes: Float32Array[] = [];
  let height = new Float32Array(0);
  let velocity = new Float32Array(0);
  let glow = new Float32Array(0);
  /** Seconds after a morph at which each peg switches. */
  let delay = new Float32Array(0);
  const pegFloats = new Float32Array(maxTiles * 2);

  let clock = 0;
  let shape = 0;
  let previous = 0;
  let morphAt = -99;
  let pointer: { x: number; y: number } | null = null;
  let ripple = { x: 0, y: 0, at: -99 };
  /** Something changed that the settled check can't see. */
  let dirty = true;

  const fit = () => {
    const ratio = canvasRatio({
      dpr,
      width: cssWidth,
      height: cssHeight,
      lite: options.lite,
    });
    const w = Math.max(1, Math.round(cssWidth * ratio));
    const h = Math.max(1, Math.round(cssHeight * ratio));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  };

  const lay = () => {
    layout = boardLayout(cssWidth, cssHeight, maxTiles);
    tiles = Math.min(maxTiles, layout.cols * layout.rows);
    shapes = options.masks.map((mask) =>
      coverage(mask, options.maskSize, layout)
    );
    // A new grid starts settled on the current shape.
    height = Float32Array.from(shapes[shape] ?? new Float32Array(tiles));
    velocity = new Float32Array(tiles);
    glow = new Float32Array(tiles);
    delay = new Float32Array(tiles);
    const far = Math.hypot(cssWidth, cssHeight) / 2 || 1;
    for (let i = 0; i < tiles; i++) {
      const x = layout.x0 + (i % layout.cols) * layout.cell;
      const y = layout.y0 + Math.floor(i / layout.cols) * layout.cell;
      delay[i] =
        (Math.hypot(x - layout.cx, y - layout.cy) / far) * WAVE_SECONDS;
    }
    dirty = true;
  };

  const goalOf = (i: number) => {
    const since = clock - morphAt;
    const from = shapes[previous]?.[i] ?? 0;
    const to = shapes[shape]?.[i] ?? 0;
    const base = since >= (delay[i] ?? 0) ? to : from;
    if (still) return base;
    // Raised tiles bob up more than flush pegs, which only swell a little.
    const bump = base > 0.5 ? 0.35 : 0.1;
    let goal = base;
    const x = layout.x0 + (i % layout.cols) * layout.cell;
    const y = layout.y0 + Math.floor(i / layout.cols) * layout.cell;
    if (pointer) {
      const reach = layout.cell * 2.4;
      const d2 = (x - pointer.x) ** 2 + (y - pointer.y) ** 2;
      goal += bump * Math.exp(-d2 / (2 * reach * reach));
    }
    const age = clock - ripple.at;
    if (age < 1.6) {
      const front = age * 360;
      const gap = Math.hypot(x - ripple.x, y - ripple.y) - front;
      const width = layout.cell * 1.3;
      goal +=
        bump * 1.2 * Math.exp(-(gap * gap) / (width * width)) * (1 - age / 1.6);
    }
    return goal;
  };

  /** Advances every peg; returns whether anything is still moving. */
  const step = (dt: number) => {
    let moving = false;
    const fade = Math.exp(-dt * 3.4);
    for (let i = 0; i < tiles; i++) {
      const goal = goalOf(i);
      let h = height[i] ?? 0;
      let v = velocity[i] ?? 0;
      if (still || dt === 0) {
        h = goal;
        v = 0;
      } else {
        // A peg that starts to rise during a morph starts pale.
        if (goal > 0.5 && h < 0.2 && v >= 0 && clock - morphAt < 2) {
          glow[i] = 1;
        }
        v += ((goal - h) * STIFFNESS - v * DAMPING) * dt;
        h += v * dt;
      }
      const g = (glow[i] ?? 0) * fade;
      glow[i] = g < 0.005 ? 0 : g;
      height[i] = h;
      velocity[i] = v;
      if (Math.abs(v) > 0.002 || Math.abs(goal - h) > 0.002 || g > 0) {
        moving = true;
      }
      pegFloats[i * 2] = h;
      pegFloats[i * 2 + 1] = still ? 0 : (glow[i] ?? 0);
    }
    return moving;
  };

  const writeUniforms = () => {
    const put = (offset: number, rgb: readonly number[]) => {
      uniformFloats[offset] = rgb[0] ?? 0;
      uniformFloats[offset + 1] = rgb[1] ?? 0;
      uniformFloats[offset + 2] = rgb[2] ?? 0;
      uniformFloats[offset + 3] = 1;
    };
    const scale = canvas.width / Math.max(cssWidth, 1);
    uniformFloats.set([layout.cols, layout.rows, layout.cell * scale, scale]);
    uniformFloats.set(
      [layout.x0 * scale, layout.y0 * scale, canvas.width, canvas.height],
      4
    );
    put(8, palette.world);
    put(12, palette.clay);
    put(16, palette.shade);
    put(20, palette.accent);
    uniformBuffer.write(uniformFloats.buffer);
  };

  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });
  let drewFirst = false;
  let destroyed = false;

  const draw = () => {
    if (destroyed || cssWidth < 2 || cssHeight < 2 || tiles === 0) return;
    writeUniforms();
    pegBuffer.write(pegFloats.buffer);
    const world = palette.world;
    pipeline
      .withColorAttachment({
        view: context,
        clearValue: [world[0], world[1], world[2], 1],
        loadOp: "clear",
        storeOp: "store",
      })
      .draw(6, tiles);
    if (!drewFirst) {
      drewFirst = true;
      root.device.queue
        .onSubmittedWorkDone()
        .then(resolveFirstFrame, resolveFirstFrame);
    }
  };

  const drawNow = () => {
    step(0);
    draw();
  };

  // --- Loop -----------------------------------------------------------------
  let frameId = 0;
  let running = false;
  let lastFrame = 0;

  const frame = (now: number) => {
    if (!running || destroyed) return;
    frameId = requestAnimationFrame(frame);
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 1 / 30) : 1 / 60;
    lastFrame = now;
    clock += dt;
    const moving = step(dt);
    // Settled and nothing new: leave the last frame on screen.
    if (!moving && !dirty) return;
    dirty = false;
    draw();
  };

  return {
    firstFrame,
    resize(pixelRatio) {
      dpr = pixelRatio;
      cssWidth = canvas.clientWidth;
      cssHeight = canvas.clientHeight;
      fit();
      lay();
      drawNow();
    },
    morph(index) {
      const next = Math.max(0, Math.min(options.masks.length - 1, index));
      if (next === shape) return;
      previous = shape;
      shape = next;
      morphAt = clock;
      dirty = true;
      if (still || !running) drawNow();
    },
    setPointer(point) {
      if (still) return;
      pointer = point;
      dirty = true;
    },
    tap(x, y) {
      if (still) return;
      ripple = { x, y, at: clock };
      dirty = true;
    },
    setPalette(next) {
      palette = next;
      dirty = true;
      if (!running) draw();
    },
    start() {
      if (still) {
        drawNow();
        return;
      }
      if (running || destroyed) return;
      running = true;
      lastFrame = 0;
      dirty = true;
      frameId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(frameId);
    },
    destroy() {
      destroyed = true;
      running = false;
      cancelAnimationFrame(frameId);
      resolveFirstFrame();
      root.destroy();
    },
  };
}
