/**
 * WebGPU tile mosaic, written with TypeGPU.
 *
 * Every tile of the band owns a slice of particles. Each particle keeps a
 * fixed random sample (u, v); a compute pass maps that sample into the tile's
 * current shape (square, circle, triangle…), springs the particle toward it,
 * pushes it away from the pointer and eases its colour toward the tile's tone.
 * Changing a tile's shape therefore makes its particles fly into the new one.
 * A render pass draws each particle as a small soft dot (6 vertices per
 * instance).
 *
 * Shaders are WGSL bodies: `unplugin-typegpu` (needed for `'use gpu'`
 * TypeScript shaders) has no Turbopack integration, so this file stays plain
 * TypeScript and needs no bundler plugin.
 *
 * Browser-only: import it dynamically from a client component.
 */
import { tgpu, d } from "typegpu";
import {
  SHAPES,
  TONES,
  randomTile,
  type MosaicLayout,
  type Tile,
  type Tone,
} from "@/lib/gpu/mosaicLayout";

const WORKGROUP = 64;
const REVEAL_MS = 1700;
const MORPH_EVERY_MS = 2100;

const Particle = d.struct({
  pos: d.vec2f,
  vel: d.vec2f,
  /** x, y: sample in the unit square, z: tile index, w: grain 0..1 */
  seed: d.vec4f,
  color: d.vec4f,
});

const Params = d.struct({
  time: d.f32,
  dt: d.f32,
  reveal: d.f32,
  pointSize: d.f32,
  pointer: d.vec2f,
  pointerForce: d.f32,
  burst: d.f32,
  burstAt: d.vec2f,
  origin: d.vec2f,
  cols: d.f32,
  rows: d.f32,
});

export type Rgba = readonly [number, number, number, number];
export type Palette = Record<Tone, Rgba>;

export interface MosaicFieldOptions {
  layout: MosaicLayout;
  palette: Palette;
  /** Tile edge in CSS pixels, used to pick the particle density. */
  tilePx: number;
  /** Halve the particle count (low-memory devices). */
  lite?: boolean;
}

export interface MosaicField {
  /** Resolves once the first frame has been drawn. */
  readonly firstFrame: Promise<void>;
  readonly count: number;
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  /** Pointer in tile units, or null when it has left the band. */
  setPointer(point: { x: number; y: number } | null): void;
  setPalette(palette: Palette): void;
  /** Reshuffles the tile under a point and blows the particles outward. */
  poke(point: { x: number; y: number }): void;
  /** Particles burst out of the logo tile into the mosaic. */
  reveal(): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

const tileVec = (tile: Tile) =>
  d.vec4f(SHAPES.indexOf(tile.shape), tile.rot, TONES.indexOf(tile.tone), 0);

const paletteVecs = (palette: Palette) =>
  TONES.map((tone) => d.vec4f(...palette[tone]));

/** Dots per tile: enough that a shape reads solid, capped for phones. */
export function particlesPerTile(tilePx: number, lite = false): number {
  const dense = Math.round((tilePx * tilePx) / 5.5);
  const capped = Math.min(2200, Math.max(260, dense));
  return lite ? Math.round(capped / 2) : capped;
}

function seedParticles(
  layout: MosaicLayout,
  perTile: number,
  palette: Palette
): Float32Array<ArrayBuffer> {
  const count = layout.tiles.length * perTile;
  const floats = new Float32Array(new ArrayBuffer(count * 48));
  const ox = (layout.logo % layout.cols) + 0.5;
  const oy = Math.floor(layout.logo / layout.cols) + 0.5;
  layout.tiles.forEach((tile, index) => {
    const [r, g, b] = palette[tile.tone];
    for (let j = 0; j < perTile; j++) {
      const o = (index * perTile + j) * 12;
      floats[o] = ox + (Math.random() - 0.5) * 0.3;
      floats[o + 1] = oy + (Math.random() - 0.5) * 0.3;
      floats[o + 4] = Math.random();
      floats[o + 5] = Math.random();
      floats[o + 6] = index;
      floats[o + 7] = Math.random();
      floats[o + 8] = r;
      floats[o + 9] = g;
      floats[o + 10] = b;
      floats[o + 11] = tile.shape === "empty" ? 0 : 1;
    }
  });
  return floats;
}

export async function createMosaicField(
  canvas: HTMLCanvasElement,
  options: MosaicFieldOptions
): Promise<MosaicField> {
  const { layout } = options;
  const tiles: Tile[] = layout.tiles.map((tile) => ({ ...tile }));
  const perTile = particlesPerTile(options.tilePx, options.lite);
  const count = tiles.length * perTile;
  const origin = d.vec2f(
    (layout.logo % layout.cols) + 0.5,
    Math.floor(layout.logo / layout.cols) + 0.5
  );

  const root = await tgpu.init();
  const context = root.configureContext({ canvas, alphaMode: "premultiplied" });

  const particleBuffer = root
    .createBuffer(d.arrayOf(Particle, count), (buffer) => {
      buffer.write(seedParticles(layout, perTile, options.palette).buffer);
    })
    .$usage("storage");
  const particlesMutable = particleBuffer.as("mutable");
  const particlesReadonly = particleBuffer.as("readonly");

  const tileBuffer = root
    .createBuffer(d.arrayOf(d.vec4f, tiles.length), tiles.map(tileVec))
    .$usage("storage");
  const tilesReadonly = tileBuffer.as("readonly");

  const palette = root.createUniform(
    d.arrayOf(d.vec4f, TONES.length),
    paletteVecs(options.palette)
  );

  const params = root.createUniform(Params, {
    time: 0,
    dt: 0,
    reveal: 0,
    pointSize: 0.015,
    pointer: d.vec2f(-99, -99),
    pointerForce: 0,
    burst: 0,
    burstAt: d.vec2f(-99, -99),
    origin,
    cols: layout.cols,
    rows: layout.rows,
  });

  // Maps a uniform sample in the unit square onto a shape, area-preserving,
  // so the dots stay evenly spread. Indices follow SHAPES.
  const shapePoint = tgpu.fn(
    [d.u32, d.vec2f, d.f32],
    d.vec2f
  )(/* wgsl */ `(
  shape: u32,
  uv: vec2f,
  grain: f32
) -> vec2f {
  switch shape {
    case 2u: {
      let r = 0.5 * sqrt(uv.x);
      let a = 6.2831853 * uv.y;
      return vec2f(0.5 + r * cos(a), 0.5 + r * sin(a));
    }
    case 3u: {
      return vec2f(min(uv.x, uv.y), max(uv.x, uv.y));
    }
    case 4u: {
      let r = sqrt(uv.x);
      let a = 1.5707963 * uv.y;
      return vec2f(r * cos(a), 1.0 - r * sin(a));
    }
    case 5u: {
      if (grain < 0.56) {
        return vec2f(uv.x, 0.5 + 0.5 * uv.y);
      }
      let r = 0.5 * sqrt(uv.x);
      let a = 3.1415927 * (1.0 + uv.y);
      return vec2f(0.5 + r * cos(a), 0.5 + r * sin(a));
    }
    case 6u: {
      let q = uv - vec2f(0.5, 0.5);
      return vec2f(0.5, 0.5) + vec2f(q.x - q.y, q.x + q.y) * 0.5;
    }
    default: {}
  }
  return uv;
}`);

  const integrate = tgpu
    .computeFn({
      workgroupSize: [WORKGROUP],
      in: { gid: d.builtin.globalInvocationId },
    })(
      /* wgsl */ `{
  let i = in.gid.x;
  if (i >= ${count}u) {
    return;
  }
  var p = particles[i];
  let tileIndex = u32(p.seed.z);
  let tile = tiles[tileIndex];
  let shape = u32(tile.x);
  var local = shapePoint(shape, p.seed.xy, p.seed.w);
  let turns = u32(tile.y);
  for (var k = 0u; k < turns; k = k + 1u) {
    local = vec2f(1.0 - local.y, local.x);
  }
  let cell = vec2f(f32(tileIndex % ${layout.cols}u), f32(tileIndex / ${layout.cols}u));
  let wobble = vec2f(
    sin(params.time * 1.3 + p.seed.w * 40.0),
    cos(params.time * 1.1 + p.seed.x * 30.0)
  ) * 0.008;
  let home = cell + local + wobble;
  let start = params.origin + (p.seed.xy - vec2f(0.5, 0.5)) * 0.3;
  let goal = mix(start, home, params.reveal);

  var force = (goal - p.pos) * mix(34.0, 22.0, p.seed.w);
  let away = p.pos - params.pointer;
  let dist = length(away);
  if (dist < 0.9 && dist > 0.0001) {
    force += (away / dist) * (0.9 - dist) * 110.0 * params.pointerForce;
  }
  if (params.burst > 0.0) {
    let blast = p.pos - params.burstAt;
    let blastDist = length(blast);
    if (blastDist < 1.8 && blastDist > 0.0001) {
      force += (blast / blastDist) * (1.8 - blastDist) * 1400.0 * params.burst;
    }
  }
  let dt = params.dt;
  p.vel = (p.vel + force * dt) * exp(-6.5 * dt);
  p.pos = p.pos + p.vel * dt;

  var tint = palette[u32(tile.z)];
  if (shape == 0u) {
    tint.a = 0.0;
  }
  p.color = mix(p.color, tint, 1.0 - exp(-5.0 * dt));
  particles[i] = p;
}`
    )
    .$uses({
      particles: particlesMutable,
      tiles: tilesReadonly,
      palette,
      params,
      shapePoint,
    });

  const drawVertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex, iid: d.builtin.instanceIndex },
      out: { pos: d.builtin.position, uv: d.vec2f, tint: d.vec4f },
    })(
      /* wgsl */ `{
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let p = particles[in.iid];
  let corner = corners[in.vid];
  let speed = clamp(length(p.vel) * 0.25, 0.0, 1.0);
  let size = params.pointSize * (0.85 + p.seed.w * 0.4) * (1.0 + speed * 0.6);
  let world = p.pos + corner * size;

  var tint = p.color;
  tint.a = tint.a * smoothstep(0.0, 0.06, params.reveal);

  var result: Out;
  result.pos = vec4f(
    world.x / params.cols * 2.0 - 1.0,
    1.0 - world.y / params.rows * 2.0,
    0.0,
    1.0
  );
  result.uv = corner;
  result.tint = tint;
  return result;
}`
    )
    .$uses({ particles: particlesReadonly, params });

  const drawFragment = tgpu.fragmentFn({
    in: { uv: d.vec2f, tint: d.vec4f },
    out: d.vec4f,
  })(/* wgsl */ `{
  let r = length(in.uv);
  let a = (1.0 - smoothstep(0.62, 1.0, r)) * in.tint.a;
  return vec4f(in.tint.rgb * a, a);
}`);

  const computePipeline = root.createComputePipeline({ compute: integrate });
  const renderPipeline = root.createRenderPipeline({
    vertex: drawVertex,
    fragment: drawFragment,
    targets: {
      format: navigator.gpu.getPreferredCanvasFormat(),
      blend: {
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
      },
    },
  });
  await Promise.all([computePipeline.initAsync(), renderPipeline.initAsync()]);

  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });

  let frameId = 0;
  let running = false;
  let destroyed = false;
  let lastTime = 0;
  let elapsed = 0;
  let revealStart: number | null = null;
  let pointer: { x: number; y: number } | null = null;
  let pointerForce = 0;
  let burst = 0;
  let burstAt = { x: -99, y: -99 };
  let tilePx = Math.max(1, options.tilePx);
  let drewFirst = false;
  let sinceMorph = 0;

  const writeTiles = () => tileBuffer.write(tiles.map(tileVec));

  const morph = (index: number) => {
    if (index === layout.logo || index < 0 || index >= tiles.length) return;
    let next = randomTile();
    const current = tiles[index];
    // Always change something visible.
    while (
      current &&
      next.shape === current.shape &&
      next.tone === current.tone
    ) {
      next = randomTile();
    }
    tiles[index] = next;
  };

  const frame = (now: number) => {
    if (!running || destroyed) return;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 1 / 30) : 1 / 60;
    lastTime = now;
    elapsed += dt;

    let reveal = 0;
    if (revealStart !== null) {
      const t = Math.min((now - revealStart) / REVEAL_MS, 1);
      reveal = 1 - Math.pow(1 - t, 4);
      if (t >= 1) {
        sinceMorph += dt * 1000;
        if (sinceMorph >= MORPH_EVERY_MS) {
          sinceMorph = 0;
          morph(Math.floor(Math.random() * tiles.length));
          if (Math.random() < 0.5)
            morph(Math.floor(Math.random() * tiles.length));
          writeTiles();
        }
      }
    }
    pointerForce += ((pointer ? 1 : 0) - pointerForce) * Math.min(dt * 8, 1);

    params.write({
      time: elapsed,
      dt,
      reveal,
      // ~1.6 CSS px dot radius, in tile units.
      pointSize: 1.6 / tilePx,
      pointer: pointer ? d.vec2f(pointer.x, pointer.y) : d.vec2f(-99, -99),
      pointerForce,
      burst,
      burstAt: d.vec2f(burstAt.x, burstAt.y),
      origin,
      cols: layout.cols,
      rows: layout.rows,
    });
    burst = 0;

    const encoder = root.createCommandEncoder();
    computePipeline
      .with(encoder)
      .dispatchWorkgroups(Math.ceil(count / WORKGROUP));
    renderPipeline
      .with(encoder)
      .withColorAttachment({
        view: context,
        clearValue: [0, 0, 0, 0],
        loadOp: "clear",
        storeOp: "store",
      })
      .draw(6, count);
    encoder.submit();

    if (!drewFirst) {
      drewFirst = true;
      root.device.queue
        .onSubmittedWorkDone()
        .then(resolveFirstFrame, resolveFirstFrame);
    }
    frameId = requestAnimationFrame(frame);
  };

  return {
    firstFrame,
    count,
    resize(cssWidth, cssHeight, dpr) {
      const ratio = Math.min(dpr, 2);
      canvas.width = Math.max(1, Math.round(cssWidth * ratio));
      canvas.height = Math.max(1, Math.round(cssHeight * ratio));
      tilePx = Math.max(1, cssWidth / layout.cols);
    },
    setPointer(point) {
      pointer = point;
    },
    setPalette(next) {
      palette.write(paletteVecs(next));
    },
    poke(point) {
      if (revealStart === null) return;
      const col = Math.floor(point.x);
      const row = Math.floor(point.y);
      if (col < 0 || col >= layout.cols || row < 0 || row >= layout.rows) {
        return;
      }
      morph(row * layout.cols + col);
      writeTiles();
      burst = 1;
      burstAt = point;
      sinceMorph = 0;
    },
    reveal() {
      if (revealStart === null) revealStart = performance.now();
    },
    start() {
      if (running || destroyed) return;
      running = true;
      lastTime = 0;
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
