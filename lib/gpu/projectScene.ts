/**
 * The /projects page in WebGPU, drawn with TypeGPU: one device, one texture
 * array holding every project's screenshot, and two pipelines over it.
 *
 * - The wall: a concave arc of screenshot tiles around the camera, rows
 *   drifting opposite ways, mirrored on a glossy floor. Scrolling the page
 *   whips it (faster drift, tiles flip like blinds, a chromatic smear), a
 *   drag grabs and flings it, and tiles near the pointer lift toward you.
 * - The cards: each card's screenshot on its own canvas, at rest unless
 *   asked: a liquid lens with a chromatic rim follows the pointer over it,
 *   and a card a filter change brings in develops out of a pixel mosaic.
 *   Cards never move with the scroll.
 *
 * Only what is on screen is drawn: the wall while visible, a card only
 * while something on it moves. The wall has a pause: it freezes the drift
 * and the clock (a drag still moves it). Shaders are WGSL bodies (no
 * `unplugin-typegpu`: no Turbopack support); WGSL reserves many everyday
 * words (`target`, `active`, `filter`, …), so keep them out of names here.
 * Browser-only: import it dynamically.
 */
import { tgpu, d } from "typegpu";

import type { Rgb, ScenePalette } from "@/lib/gpu/palette";
import { canvasRatio } from "@/lib/gpu/resolution";
import {
  BOB,
  BOB_WAVE,
  MAX_SHOTS,
  ROW_SPEEDS,
  ROW_SPREAD,
  SHOT_HEIGHT,
  SHOT_WIDTH,
  WALL,
  coverCrop,
  hitTile,
  pitch,
  rowStep,
  rowsLift,
  unitsPerPixel,
  wallColumns,
  wallFov,
  wallLayer,
  wallRows,
  whipFor,
} from "@/lib/gpu/projectWall";

/** Most wall tiles: three rows of the most columns any shot count needs. */
const MAX_TILES = 3 * wallColumns(MAX_SHOTS);

export interface ShotSource {
  /** Same-origin image URL, or null to draw the placeholder. */
  url: string | null;
  title: string;
  /** Short label for the placeholder, e.g. the category. */
  label: string;
}

export interface ProjectSceneOptions {
  shots: readonly ShotSource[];
  palette: ScenePalette;
  /** Touch or weak device: lower resolution, 30fps. */
  lite?: boolean;
  /** Reduced motion: still frames, no pointer response. */
  still?: boolean;
  /** Font for the placeholders, e.g. the body's computed font family. */
  font?: string;
}

export interface CardView {
  canvas: HTMLCanvasElement;
  layer: number;
  /** Stage tint behind the mosaic before it develops. */
  tone: Rgb;
  /** Already on screen when added: skip the develop. */
  revealed: boolean;
}

export interface ProjectScene {
  /** Resolves once the screenshots are in and the first frame is drawn. */
  readonly ready: Promise<void>;
  /** Replace the set of card canvases (keeps the ones still present). */
  setCards(cards: readonly CardView[]): void;
  setCardVisible(canvas: HTMLCanvasElement, visible: boolean): void;
  /** Pointer over a card canvas in its CSS px, or null when off it. */
  setCardPointer(
    canvas: HTMLCanvasElement | null,
    point?: { x: number; y: number }
  ): void;
  setWallVisible(visible: boolean): void;
  /** Pointer over the wall, -1..1 each way (y up), or null. */
  setWallPointer(point: { x: number; y: number } | null): void;
  /** Drag the wall by CSS px (positive: rightward). */
  dragWall(dx: number): void;
  /** Let go: fling at this speed, CSS px per second. */
  releaseWall(velocity: number): void;
  /** Page scroll speed, CSS px per second. */
  setScrollVelocity(velocity: number): void;
  /** Freeze the wall's drift, clock and whip. */
  setPaused(paused: boolean): void;
  /** While the page scrolls nothing under the pointer lights up. */
  setScrolling(scrolling: boolean): void;
  /** The screenshot layer of the wall tile at a point (-1..1, y up), or -1. */
  tileAt(point: { x: number; y: number }): number;
  setPalette(palette: ScenePalette): void;
  /** Re-reads every canvas' layout size. */
  resize(dpr: number): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

const MIPS = Math.floor(Math.log2(Math.max(SHOT_WIDTH, SHOT_HEIGHT))) + 1;

/** All vec4f, so the WGSL layout has no padding. */
const Wall = d.struct({
  /** canvas w px, h px, px per CSS px, clock */
  view: d.vec4f,
  /** unused, unused, aspect, tan(half vertical fov) */
  cam: d.vec4f,
  /** drift offset of rows 0, 1, 2 (world units), unused */
  rows: d.vec4f,
  /** whip -1..1, shot count, row step, columns */
  drift: d.vec4f,
  /** rows, lift, unused, unused */
  shape: d.vec4f,
  /** unused (the hover is per tile, in its own buffer) */
  pointer: d.vec4f,
  accent: d.vec4f,
  bezel: d.vec4f,
});
const WALL_FLOATS = 32;

const Shot = d.struct({
  /** canvas w px, h px, px per CSS px, clock */
  view: d.vec4f,
  /** layer, hover energy, pointer reach, reveal 0..1 */
  look: d.vec4f,
  /** pointer x, y (canvas px), unused, seed */
  pointer: d.vec4f,
  tone: d.vec4f,
  accent: d.vec4f,
});
const SHOT_FLOATS = 20;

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

const f = (n: number) => n.toFixed(4);

/** A titled card for a project without a screenshot (or one that failed). */
function placeholder(
  source: ShotSource,
  palette: ScenePalette,
  font: string
): OffscreenCanvas {
  const canvas = new OffscreenCanvas(SHOT_WIDTH, SHOT_HEIGHT);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const css = (rgb: Rgb, a = 1) =>
    `rgba(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)}, ${a})`;
  const fill = ctx.createLinearGradient(0, 0, SHOT_WIDTH, SHOT_HEIGHT);
  fill.addColorStop(0, css(palette.accent));
  fill.addColorStop(1, css(palette.shade));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, SHOT_WIDTH, SHOT_HEIGHT);
  // A blueprint grid, so it reads as a plan rather than an empty frame.
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= SHOT_WIDTH; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, SHOT_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= SHOT_HEIGHT; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(SHOT_WIDTH, y + 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.font = `600 26px ui-monospace, "JetBrains Mono", monospace`;
  ctx.fillText(source.label.toUpperCase(), 64, 96);
  ctx.fillStyle = "#fff";
  let size = 112;
  ctx.font = `700 ${size}px ${font}`;
  while (ctx.measureText(source.title).width > SHOT_WIDTH - 128 && size > 40) {
    size -= 6;
    ctx.font = `700 ${size}px ${font}`;
  }
  ctx.fillText(source.title, 60, SHOT_HEIGHT - 84);
  return canvas;
}

async function loadShot(url: string): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const full = await createImageBitmap(await response.blob());
  try {
    const crop = coverCrop(full.width, full.height);
    return await createImageBitmap(full, crop.sx, crop.sy, crop.sw, crop.sh, {
      resizeWidth: SHOT_WIDTH,
      resizeHeight: SHOT_HEIGHT,
      resizeQuality: "high",
    });
  } finally {
    full.close();
  }
}

export async function createProjectScene(
  wallCanvas: HTMLCanvasElement | null,
  options: ProjectSceneOptions
): Promise<ProjectScene> {
  const root = await tgpu.init();
  const device = root.device;
  const format = navigator.gpu.getPreferredCanvasFormat();
  const sources = options.shots.slice(0, MAX_SHOTS);
  const count = Math.max(1, sources.length);
  let palette = options.palette;
  const still = Boolean(options.still);

  // --- Screenshots ----------------------------------------------------------
  const rawShots = device.createTexture({
    size: [SHOT_WIDTH, SHOT_HEIGHT, count],
    format: "rgba8unorm",
    mipLevelCount: MIPS,
    usage:
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_DST |
      GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const shotsTexture = root
    .createTexture(
      {
        size: [SHOT_WIDTH, SHOT_HEIGHT, count],
        format: "rgba8unorm",
        mipLevelCount: MIPS,
      },
      rawShots
    )
    .$usage("sampled", "render");
  const shots = shotsTexture.createView(d.texture2dArray(d.f32));
  const smp = root.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
    maxAnisotropy: 4,
  });

  // Shots go up as plain pixels (`writeTexture`), not through
  // `copyExternalImageToTexture`: that shares the image between the 2D canvas
  // and WebGPU backends, and where those differ (Linux SwiftShader) the copy
  // dropped the whole GPU connection, so the wall never came up.
  const staging = new OffscreenCanvas(SHOT_WIDTH, SHOT_HEIGHT).getContext(
    "2d",
    { willReadFrequently: true }
  );
  if (!staging) throw new Error("no 2D context for the screenshots");
  const upload = (
    layer: number,
    source: ImageBitmap | OffscreenCanvas
  ): void => {
    staging.clearRect(0, 0, SHOT_WIDTH, SHOT_HEIGHT);
    staging.drawImage(source, 0, 0, SHOT_WIDTH, SHOT_HEIGHT);
    const { data } = staging.getImageData(0, 0, SHOT_WIDTH, SHOT_HEIGHT);
    device.queue.writeTexture(
      { texture: rawShots, origin: [0, 0, layer] },
      data,
      { bytesPerRow: SHOT_WIDTH * 4, rowsPerImage: SHOT_HEIGHT },
      [SHOT_WIDTH, SHOT_HEIGHT]
    );
  };
  const font = options.font || "system-ui, sans-serif";
  // Placeholders first, so no tile is ever blank; photos replace them.
  sources.forEach((source, layer) =>
    upload(layer, placeholder(source, palette, font))
  );
  if (sources.length === 0) {
    upload(0, placeholder({ url: null, title: "", label: "" }, palette, font));
  }
  shotsTexture.generateMipmaps();

  // --- Shared helpers ---------------------------------------------------------
  const hash = tgpu.fn([d.vec2f], d.f32)`(p) {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}`;

  /** Signed distance to a rounded box of half size `b`, corner radius `r`. */
  const sdBox = tgpu.fn([d.vec2f, d.vec2f, d.f32], d.f32)`(p, b, r) {
  let q = abs(p) - b + vec2f(r);
  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;
}`;

  // --- The wall ---------------------------------------------------------------
  const wallBuffer = root.createBuffer(Wall).$usage("uniform");
  const wall = wallBuffer.as("uniform");
  const wallFloats = new Float32Array(WALL_FLOATS);

  // One hover level per tile, eased on the CPU from an exact hit test
  // (`hitTile`), so only the tile under the pointer ever lights.
  const hoverBuffer = root
    .createBuffer(d.arrayOf(d.f32, MAX_TILES))
    .$usage("storage");
  const tileHover = hoverBuffer.as("readonly");
  const hoverFloats = new Float32Array(MAX_TILES);

  /**
   * World point → clip space. The camera is fixed (it never follows the
   * pointer), looking down -z from `cameraZ`; `hitTile` casts the same rays.
   */
  const toClip = tgpu.fn([d.vec3f], d.vec4f)`(p) {
  let v = p - vec3f(0.0, 0.0, ${f(WALL.cameraZ)});
  let fy = 1.0 / wall.cam.w;
  let depth = -v.z;
  return vec4f(v.x * fy / wall.cam.z, v.y * fy, (depth - 0.1) * 40.0 / 39.9, depth);
}`.$uses({ wall });

  const wallVertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex, iid: d.builtin.instanceIndex },
      out: {
        pos: d.builtin.position,
        local: d.vec2f,
        half: d.vec2f,
        layer: d.f32,
        hov: d.f32,
        shade: d.f32,
        mirror: d.f32,
        below: d.f32,
        seed: d.f32,
      },
    })(
      /* wgsl */ `{
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let cols = max(u32(wall.drift.w + 0.5), 1u);
  let rowCount = max(u32(wall.shape.x + 0.5), 1u);
  let tiles = cols * rowCount;
  var idx = in.iid;
  var mirror = 0.0;
  if (idx >= tiles) {
    idx = idx - tiles;
    mirror = 1.0;
  }
  let row = idx / cols;
  let col = idx % cols;
  let shotCount = max(u32(wall.drift.y + 0.5), 1u);
  let step = u32(wall.drift.z + 0.5);
  let layer = (col + row * step) % shotCount;

  // Place the tile along its row, looping round the arc.
  let span = f32(cols) * ${f(pitch)};
  var offs = wall.rows.x;
  if (row == 1u) {
    offs = wall.rows.y;
  } else if (row == 2u) {
    offs = wall.rows.z;
  }
  var s = f32(col) * ${f(pitch)} + offs + f32(row) * ${f(pitch * 0.5)};
  s = s - span * floor(s / span + 0.5);
  let phi = s / ${f(WALL.radius)};

  let whip = wall.drift.x;
  let clock = wall.view.w;
  let rowsH = f32(rowCount) * ${f(WALL.tileHeight)} + f32(rowCount - 1u) * ${f(WALL.gap)};
  let mid = f32(rowCount - 1u) * 0.5;
  var y = wall.shape.y + (mid - f32(row)) * ${f(WALL.tileHeight + WALL.gap)};
  // Rows pull apart as the page whips past, and bob a little always
  // (\`rowY\` and \`bob\` in projectWall.ts, which the hit test uses).
  y += (mid - f32(row)) * abs(whip) * ${f(ROW_SPREAD)};
  y += sin(phi * ${f(BOB_WAVE)} + clock * 0.6 + f32(row) * 1.7) * ${f(BOB)};
  let floorY = wall.shape.y - rowsH * 0.5 - ${f(WALL.gap * 0.6)};

  let center = vec3f(sin(phi) * ${f(WALL.radius)}, y, -cos(phi) * ${f(WALL.radius)});
  let tangent = vec3f(cos(phi), 0.0, sin(phi));
  let inward = vec3f(-sin(phi), 0.0, cos(phi));

  // The hovered tile comes toward the camera along its own line of sight,
  // so it grows in place instead of sliding across the screen.
  let hov = tileHover[idx];
  let toEye = normalize(vec3f(0.0, 0.0, ${f(WALL.cameraZ)}) - center);

  // Whipping turns the tiles about their upright axis, like blinds, in a
  // ripple along the row (fixed in space, so tiles never flutter);
  // alternate rows turn the other way.
  let rowSign = select(1.0, -1.0, (row % 2u) == 1u);
  let turn = whip * 0.95 * rowSign * (0.75 + 0.25 * sin(phi * 3.0));
  let right = tangent * cos(turn) + inward * sin(turn);
  let facing = cos(turn);

  let c = corners[in.vid];
  let half = vec2f(${f(WALL.tileWidth / 2)}, ${f(WALL.tileHeight / 2)});
  let grow = 1.0 + hov * 0.1;
  var p = center + toEye * hov * 0.55
    + right * c.x * half.x * grow
    + vec3f(0.0, 1.0, 0.0) * c.y * half.y * grow;
  var below = 0.0;
  if (mirror > 0.5) {
    p.y = 2.0 * floorY - p.y;
    below = floorY - p.y;
  }

  var result: Out;
  result.pos = toClip(p);
  if (abs(phi) > ${f(WALL.cull)}) {
    result.pos = vec4f(0.0, 0.0, 2.0, 1.0);
  }
  result.local = c * half;
  result.half = half;
  result.layer = f32(layer);
  result.hov = hov;
  result.shade = 0.55 + 0.45 * abs(facing);
  result.mirror = mirror;
  result.below = below;
  result.seed = fract(f32(col) * 0.618 + f32(row) * 0.37);
  return result;
}`
    )
    .$uses({ wall, toClip, tileHover });

  const wallFragment = tgpu
    .fragmentFn({
      in: {
        pos: d.builtin.position,
        local: d.vec2f,
        half: d.vec2f,
        layer: d.f32,
        hov: d.f32,
        shade: d.f32,
        mirror: d.f32,
        below: d.f32,
        seed: d.f32,
      },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  let half = in.half;
  let outerD = sdBox(in.local, half, 0.09);
  let aa = max(fwidth(outerD), 0.0008);
  let outer = 1.0 - smoothstep(-aa, aa, outerD);
  let bz = 0.035;
  let inHalf = half - vec2f(bz);
  let innerD = sdBox(in.local, inHalf, 0.06);
  let inner = 1.0 - smoothstep(-aa, aa, innerD);

  var uv = (in.local + inHalf) / (2.0 * inHalf);
  uv = vec2f(uv.x, 1.0 - uv.y);
  uv = clamp(uv, vec2f(0.0), vec2f(1.0));
  let layer = i32(in.layer + 0.5);
  // A chromatic smear along the drift while the page whips.
  let split = vec2f(wall.drift.x * 0.02, 0.0);
  let cr = textureSample(shots, smp, uv + split, layer).r;
  let cg = textureSample(shots, smp, uv, layer).g;
  let cb = textureSample(shots, smp, uv - split, layer).b;
  var img = vec3f(cr, cg, cb);

  // A glare band sweeps across each screen now and then.
  let sweep = fract((uv.x + uv.y) * 0.35 - wall.view.w * 0.09 + in.seed);
  let glare = smoothstep(0.0, 0.03, sweep) * (1.0 - smoothstep(0.03, 0.09, sweep));
  img += vec3f(1.0) * glare * (0.12 + in.hov * 0.2);
  img *= 1.0 + in.hov * 0.08;

  let bezel = mix(wall.bezel.rgb, wall.accent.rgb, clamp(in.hov * 1.2, 0.0, 1.0));
  var col = mix(bezel, img, inner) * in.shade;

  var alpha = outer;
  // The floor reflection fades with depth below the floor line.
  alpha *= mix(1.0, 0.2 * exp(-in.below * 1.5), in.mirror);
  // Soft edges, so the arc runs off into the page.
  let px = in.pos.x / max(wall.view.x, 1.0);
  alpha *= smoothstep(0.0, 0.12, px) * (1.0 - smoothstep(0.88, 1.0, px));
  let py = in.pos.y / max(wall.view.y, 1.0);
  alpha *= smoothstep(0.0, 0.05, py) * (1.0 - smoothstep(0.9, 1.0, py));
  if (alpha < 0.004) {
    discard;
  }
  return vec4f(col * alpha, alpha);
}`
    )
    .$uses({ wall, shots, smp, sdBox });

  const wallPipeline = root.createRenderPipeline({
    vertex: wallVertex,
    fragment: wallFragment,
    targets: { format, blend: blendOver },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });

  // --- The cards --------------------------------------------------------------
  const shotBuffer = root.createBuffer(Shot).$usage("uniform");
  const shot = shotBuffer.as("uniform");
  const shotFloats = new Float32Array(SHOT_FLOATS);

  const fullScreen = tgpu.vertexFn({
    in: { vid: d.builtin.vertexIndex },
    out: { pos: d.builtin.position },
  })(/* wgsl */ `{
  var corners = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var result: Out;
  result.pos = vec4f(corners[in.vid], 0.0, 1.0);
  return result;
}`);

  const shotFragment = tgpu
    .fragmentFn({ in: { pos: d.builtin.position }, out: d.vec4f })(
      /* wgsl */ `{
  let size = max(shot.view.xy, vec2f(1.0));
  let ratio = max(shot.view.z, 0.25);
  let t = shot.view.w;
  let layer = i32(shot.look.x + 0.5);
  let energy = shot.look.y;
  let reach = shot.look.z;
  let reveal = shot.look.w;
  let seed = shot.pointer.w;

  // Develop: the picture resolves block by block out of a coarse mosaic.
  let cellSize = 40.0 * ratio;
  let cell = floor(in.pos.xy / cellSize);
  let rnd = hash(cell + vec2f(seed * 31.0, seed * 17.0));
  let prog = clamp(reveal * 1.8 - rnd * 0.8, 0.0, 1.0);
  let ease = prog * prog * (3.0 - 2.0 * prog);
  let block = max(mix(cellSize, 1.0, ease), 1.0);
  let snapped = (floor(in.pos.xy / block) + vec2f(0.5)) * block;
  var uv = select(snapped, in.pos.xy, ease > 0.995) / size;

  // Hover: a slight push toward the pointer, then the lens.
  let at = shot.pointer.xy / size;
  uv = at + (uv - at) / (1.0 + energy * 0.035);
  let aspect = size.x / size.y;
  let stretch = vec2f(aspect, 1.0);
  let rel = (uv - at) * stretch;
  let dist = length(rel);
  let rad = 0.24;
  let inside = (1.0 - smoothstep(rad * 0.94, rad, dist)) * reach;
  let x = clamp(dist / rad, 0.0, 1.0);
  let dir = rel / max(dist, 0.0001);
  // A bulge: magnified in the middle, compressed toward the rim.
  let bulge = mix(1.0, 0.5 + 0.5 * x * x, inside);
  // Rings run out from the lens across the rest of the shot.
  let outside = max(dist - rad, 0.0);
  let ripple = sin(outside * 55.0 - t * 5.0) * exp(-outside * 8.0) * 0.005 * reach;
  let base = at + (rel * bulge + dir * ripple) / stretch;
  let fringe = dir / stretch * (0.014 * x * x * inside);
  let r = textureSampleLevel(shots, smp, base + fringe, layer, 0.0).r;
  let g = textureSampleLevel(shots, smp, base, layer, 0.0).g;
  let b = textureSampleLevel(shots, smp, base - fringe, layer, 0.0).b;
  var col = vec3f(r, g, b);

  // Lens rim, a specular glint, and a soft shadow just outside it.
  let rim = exp(-pow((dist - rad) / 0.006, 2.0)) * reach;
  col = mix(col, shot.accent.rgb, rim * 0.55) + vec3f(rim * 0.25);
  let glint = exp(-length(rel - vec2f(-0.4, -0.45) * rad) * 28.0) * inside;
  col += vec3f(glint * 0.35);
  let shadowBand = smoothstep(rad, rad * 1.12, dist) * (1.0 - smoothstep(rad * 1.12, rad * 1.5, dist));
  col *= 1.0 - shadowBand * 0.16 * reach;

  // Blocks still developing glow in the accent; unstarted ones show the stage.
  let developing = (1.0 - ease) * step(0.001, prog);
  col = mix(col, col * 0.55 + shot.accent.rgb * 0.55, developing * 0.7);
  let wait = 1.0 - step(0.001, prog);
  let dotOn = 1.0 - smoothstep(0.16, 0.22, length(fract(in.pos.xy / cellSize) - vec2f(0.5)));
  let idle = shot.tone.rgb * (0.92 + dotOn * 0.08);
  col = mix(col, idle, wait);
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}`
    )
    .$uses({ shot, shots, smp, hash });

  const shotPipeline = root.createRenderPipeline({
    vertex: fullScreen,
    fragment: shotFragment,
    targets: { format },
  });

  await Promise.all([wallPipeline.initAsync(), shotPipeline.initAsync()]);

  // --- Wall state ---------------------------------------------------------------
  const wallContext = wallCanvas
    ? root.configureContext({ canvas: wallCanvas, alphaMode: "premultiplied" })
    : null;
  let depth: ReturnType<typeof makeDepth> | null = null;
  function makeDepth(w: number, h: number) {
    return root
      .createTexture({ size: [w, h], format: "depth24plus" })
      .$usage("render");
  }
  const wallState = {
    visible: Boolean(wallCanvas),
    width: 0,
    height: 0,
    clock: 0,
    offsets: [0, 0, 0],
    drag: 0,
    fling: 0,
    held: false,
    whip: 0,
    whipGoal: 0,
    pointer: null as { x: number; y: number } | null,
  };
  let wallRatio = 1;
  let quality = 1;
  let dpr = 1;

  const fitWall = () => {
    if (!wallCanvas) return;
    wallRatio = canvasRatio({
      dpr,
      width: wallState.width,
      height: wallState.height,
      lite: options.lite,
      quality,
    });
    const w = Math.max(1, Math.round(wallState.width * wallRatio));
    const h = Math.max(1, Math.round(wallState.height * wallRatio));
    if (wallCanvas.width !== w || wallCanvas.height !== h || !depth) {
      wallCanvas.width = w;
      wallCanvas.height = h;
      depth?.destroy();
      depth = makeDepth(w, h);
    }
  };

  const writeWall = () => {
    if (!wallCanvas) return;
    const aspect = wallState.width / Math.max(wallState.height, 1);
    const rows = wallRows(aspect);
    wallFloats[0] = wallCanvas.width;
    wallFloats[1] = wallCanvas.height;
    wallFloats[2] = wallRatio;
    wallFloats[3] = wallState.clock;
    wallFloats[4] = 0;
    wallFloats[5] = 0;
    wallFloats[6] = aspect;
    wallFloats[7] = wallFov(aspect, rows);
    wallFloats[8] = wallState.offsets[0]!;
    wallFloats[9] = wallState.offsets[1]!;
    wallFloats[10] = wallState.offsets[2]!;
    wallFloats[11] = 0;
    wallFloats[12] = wallState.whip;
    wallFloats[13] = count;
    wallFloats[14] = rowStep(count);
    wallFloats[15] = wallColumns(count);
    wallFloats[16] = rows;
    wallFloats[17] = rowsLift(rows);
    wallFloats[18] = 0;
    wallFloats[19] = 0;
    wallFloats[20] = 0;
    wallFloats[21] = 0;
    wallFloats[22] = 0;
    wallFloats[23] = 0;
    wallFloats.set([...palette.accent, 1], 24);
    wallFloats.set([1, 1, 1, 1], 28);
    wallBuffer.write(wallFloats.buffer);
  };

  const drawWall = () => {
    if (!wallContext || !depth || wallState.width < 2) return;
    writeWall();
    const aspect = wallState.width / Math.max(wallState.height, 1);
    const instances = wallColumns(count) * wallRows(aspect) * 2;
    wallPipeline
      .withColorAttachment({
        view: wallContext,
        clearValue: [0, 0, 0, 0],
        loadOp: "clear",
        storeOp: "store",
      })
      .withDepthStencilAttachment({
        view: depth,
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      })
      .draw(6, instances);
  };

  // --- Card state -----------------------------------------------------------------
  interface Card {
    canvas: HTMLCanvasElement;
    context: ReturnType<typeof root.configureContext>;
    layer: number;
    tone: Rgb;
    seed: number;
    width: number;
    height: number;
    visible: boolean;
    reveal: number;
    /** Reveal runs once the card has been seen. */
    seen: boolean;
    energy: number;
    reach: number;
    pointer: { x: number; y: number };
    dirty: boolean;
  }
  let cards: Card[] = [];
  let hovered: HTMLCanvasElement | null = null;
  let paused = false;
  let scrolling = false;
  /** The wall tile under the pointer (hover slot), or -1. */
  let hoveredTile = -1;

  const wallView = () => {
    const aspect = wallState.width / Math.max(wallState.height, 1);
    const rows = wallRows(aspect);
    return {
      aspect,
      tanHalfFov: wallFov(aspect, rows),
      rows,
      columns: wallColumns(count),
      offsets: wallState.offsets,
      whip: wallState.whip,
      clock: wallState.clock,
    };
  };

  const fitCard = (card: Card) => {
    const ratio = canvasRatio({
      dpr,
      width: card.width,
      height: card.height,
      lite: options.lite,
    });
    const w = Math.max(1, Math.round(card.width * ratio));
    const h = Math.max(1, Math.round(card.height * ratio));
    if (card.canvas.width !== w) card.canvas.width = w;
    if (card.canvas.height !== h) card.canvas.height = h;
    card.dirty = true;
  };

  const drawCard = (card: Card) => {
    if (card.width < 2 || card.height < 2) return;
    const scale = card.canvas.width / card.width;
    shotFloats[0] = card.canvas.width;
    shotFloats[1] = card.canvas.height;
    shotFloats[2] = scale;
    shotFloats[3] = wallState.clock;
    shotFloats[4] = card.layer;
    shotFloats[5] = card.energy;
    shotFloats[6] = card.reach;
    shotFloats[7] = card.reveal;
    shotFloats[8] = card.pointer.x * scale;
    shotFloats[9] = card.pointer.y * scale;
    shotFloats[10] = 0;
    shotFloats[11] = card.seed;
    shotFloats.set([...card.tone, 1], 12);
    shotFloats.set([...palette.accent, 1], 16);
    // Queue order keeps each write paired with the pass submitted after it.
    shotBuffer.write(shotFloats.buffer);
    shotPipeline
      .withColorAttachment({
        view: card.context,
        clearValue: [0, 0, 0, 1],
        loadOp: "clear",
        storeOp: "store",
      })
      .draw(3);
    card.dirty = false;
  };

  const drawAll = () => {
    if (wallState.visible) drawWall();
    for (const card of cards) if (card.visible) drawCard(card);
  };

  // --- Screenshots arrive -------------------------------------------------------------
  let mipTimer = 0;
  const refreshMips = () => {
    window.clearTimeout(mipTimer);
    mipTimer = window.setTimeout(() => {
      if (destroyed) return;
      shotsTexture.generateMipmaps();
      for (const card of cards) card.dirty = true;
      if (!running) drawAll();
    }, 60);
  };
  const loaded = Promise.allSettled(
    sources.map(async (source, layer) => {
      if (!source.url) return;
      const bitmap = await loadShot(source.url);
      if (destroyed) return bitmap.close();
      upload(layer, bitmap);
      bitmap.close();
      refreshMips();
    })
  );

  // --- Loop ---------------------------------------------------------------------------
  let frameId = 0;
  let running = false;
  let destroyed = false;
  let lastFrame = 0;
  let lastDraw = 0;
  let late = 0;
  let sampled = 0;

  const tick = (dt: number) => {
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    const ws = wallState;
    if (!paused) ws.clock += dt;
    // A slow follow: scroll speed arrives in noisy steps, and a quick one
    // made the tiles shake while the page scrolled.
    const whipGoal = paused ? 0 : ws.whipGoal;
    ws.whip += (whipGoal - ws.whip) * ease(whipGoal === 0 ? 2.2 : 3.2);
    if (Math.abs(ws.whip) < 0.0005) ws.whip = 0;
    if (!ws.held) {
      ws.fling *= Math.exp(-dt * 2.2);
      if (Math.abs(ws.fling) < 0.001) ws.fling = 0;
    }
    const push = ws.drag + (ws.held ? 0 : ws.fling * dt);
    ws.drag = 0;
    ws.offsets = ws.offsets.map((offset, row) => {
      const speed = ROW_SPEEDS[row] ?? 0.3;
      const boost = paused ? 0 : 1 + Math.abs(ws.whip) * 7;
      return offset + speed * boost * dt + push;
    });
    // Exactly one tile lights: the one the pointer is over, if any.
    const hit =
      ws.pointer && !scrolling && !ws.held
        ? hitTile(ws.pointer.x, ws.pointer.y, wallView())
        : null;
    hoveredTile = hit ? hit.index : -1;
    let changed = false;
    for (let i = 0; i < MAX_TILES; i += 1) {
      const level = hoverFloats[i]!;
      const goal = i === hoveredTile ? 1 : 0;
      if (level === goal) continue;
      let next = level + (goal - level) * ease(goal ? 9 : 6);
      if (Math.abs(goal - next) < 0.002) next = goal;
      hoverFloats[i] = next;
      changed = true;
    }
    if (changed) hoverBuffer.write(hoverFloats.buffer);

    for (const card of cards) {
      const on = hovered === card.canvas && !scrolling ? 1 : 0;
      const before = card.energy + card.reach + card.reveal;
      card.energy += (on - card.energy) * ease(6);
      card.reach += (on - card.reach) * ease(on ? 7 : 5);
      if (card.energy < 0.001) card.energy = 0;
      if (card.reach < 0.001) card.reach = 0;
      if (card.seen && card.reveal < 1) {
        card.reveal = Math.min(1, card.reveal + dt / 1.1);
      }
      const moving =
        Math.abs(card.energy + card.reach + card.reveal - before) > 1e-5 ||
        on === 1;
      if (moving) card.dirty = true;
    }
  };

  const frame = (now: number) => {
    if (!running || destroyed) return;
    frameId = requestAnimationFrame(frame);
    const busy =
      hovered !== null ||
      hoveredTile >= 0 ||
      wallState.whip !== 0 ||
      wallState.held;
    const slot = options.lite || !busy ? 31 : 0;
    if (lastDraw && now - lastDraw < slot) return;
    const gap = lastFrame ? now - lastFrame : 16;
    lastFrame = now;
    lastDraw = now;
    const dt = Math.min(gap / 1000, 1 / 20);

    // Slow GPU: frames well past their slot for a while, render the wall smaller.
    if (gap < 250 && wallState.visible) {
      sampled += 1;
      if (gap > (slot ? 45 : 26)) late += 1;
      if (sampled >= 45) {
        if (late / sampled > 0.5 && quality > 0.55) {
          quality = Math.max(0.55, quality * 0.8);
          fitWall();
        }
        sampled = 0;
        late = 0;
      }
    }

    tick(dt);
    if (wallState.visible) drawWall();
    for (const card of cards) {
      if (card.visible && card.dirty) drawCard(card);
    }
  };

  const ready = (async () => {
    await loaded;
    if (destroyed) return;
    shotsTexture.generateMipmaps();
    drawAll();
    await device.queue.onSubmittedWorkDone();
  })();

  const cardByCanvas = (canvas: HTMLCanvasElement | null) =>
    canvas ? cards.find((card) => card.canvas === canvas) : undefined;

  return {
    ready,
    setCards(next) {
      const kept: Card[] = [];
      for (const view of next) {
        const existing = cardByCanvas(view.canvas);
        if (existing) {
          existing.layer = view.layer;
          existing.tone = view.tone;
          kept.push(existing);
          continue;
        }
        const card: Card = {
          canvas: view.canvas,
          context: root.configureContext({
            canvas: view.canvas,
            alphaMode: "opaque",
          }),
          layer: Math.min(view.layer, count - 1),
          tone: view.tone,
          seed: ((view.layer * 0.618034) % 1) + 0.1,
          width: view.canvas.clientWidth,
          height: view.canvas.clientHeight,
          visible: false,
          reveal: view.revealed || still ? 1 : 0,
          seen: view.revealed || still,
          energy: 0,
          reach: 0,
          pointer: { x: -9999, y: -9999 },
          dirty: true,
        };
        fitCard(card);
        kept.push(card);
      }
      for (const card of cards) {
        if (!kept.includes(card)) card.context.unconfigure();
      }
      cards = kept;
      if (hovered && !cardByCanvas(hovered)) hovered = null;
    },
    setCardVisible(canvas, visible) {
      const card = cardByCanvas(canvas);
      if (!card || card.visible === visible) return;
      card.visible = visible;
      if (visible) {
        card.seen = true;
        card.dirty = true;
        if (!running) drawCard(card);
      }
    },
    setCardPointer(canvas, point) {
      if (still) return;
      hovered = canvas;
      const card = cardByCanvas(canvas);
      if (card && point) card.pointer = { x: point.x, y: point.y };
    },
    setWallVisible(visible) {
      wallState.visible = Boolean(wallCanvas) && visible;
    },
    setWallPointer(point) {
      if (still) return;
      wallState.pointer = point;
    },
    dragWall(dx) {
      if (still) return;
      wallState.held = true;
      wallState.fling = 0;
      const aspect = wallState.width / Math.max(wallState.height, 1);
      const units = unitsPerPixel(
        wallState.height,
        wallFov(aspect, wallRows(aspect))
      );
      // The arc is further away at its middle than a flat wall: scale up.
      wallState.drag += dx * units * 0.9;
    },
    releaseWall(velocity) {
      if (still) return;
      wallState.held = false;
      const aspect = wallState.width / Math.max(wallState.height, 1);
      const units = unitsPerPixel(
        wallState.height,
        wallFov(aspect, wallRows(aspect))
      );
      wallState.fling = Math.max(-14, Math.min(14, velocity * units));
    },
    setScrollVelocity(velocity) {
      if (still) return;
      wallState.whipGoal = whipFor(velocity);
    },
    setPaused(next) {
      paused = next;
    },
    setScrolling(next) {
      scrolling = next;
    },
    tileAt(point) {
      if (!wallCanvas || wallState.width < 2) return -1;
      const hit = hitTile(point.x, point.y, wallView());
      return hit ? wallLayer(hit.row, hit.column, count) : -1;
    },
    setPalette(next) {
      palette = next;
      for (const card of cards) card.dirty = true;
      if (!running) drawAll();
    },
    resize(pixelRatio) {
      dpr = pixelRatio;
      if (wallCanvas) {
        wallState.width = wallCanvas.clientWidth;
        wallState.height = wallCanvas.clientHeight;
        fitWall();
      }
      for (const card of cards) {
        card.width = card.canvas.clientWidth;
        card.height = card.canvas.clientHeight;
        fitCard(card);
      }
      drawAll();
    },
    start() {
      if (still) {
        drawAll();
        return;
      }
      if (running || destroyed) return;
      running = true;
      lastFrame = 0;
      lastDraw = 0;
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
      window.clearTimeout(mipTimer);
      for (const card of cards) card.context.unconfigure();
      cards = [];
      root.destroy();
    },
  };
}
