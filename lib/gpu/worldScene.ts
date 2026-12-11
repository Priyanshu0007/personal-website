/**
 * The hero's clay world, rendered with TypeGPU (WebGPU).
 *
 * One 4x MSAA pass with a depth buffer draws, in order:
 * 1. the ground plane (with the click ripple);
 * 2. soft contact shadows, multiplied onto the ground;
 * 3. the dot fields around each district, pulsing while it is active;
 * 4. every box of the city, lit like matte clay (tower faces get window
 *    bands), rising out of the ground on reveal and lifting on hover;
 * 5. the beams from Build to Ship, with dashes flowing along them.
 *
 * The camera, district activation and scene come from `worldLayout.ts`,
 * which the SVG still shares, so both show the same city.
 *
 * Shaders are WGSL bodies: `unplugin-typegpu` (needed for `'use gpu'`
 * TypeScript shaders) has no Turbopack integration.
 *
 * Browser-only: import it dynamically from a client component.
 */
import { tgpu, d } from "typegpu";
import {
  BOX_KINDS,
  FIELD_RADIUS,
  LIGHT,
  STOPS,
  activation,
  buildWorld,
  cameraAt,
  groundAt,
  halfHeight,
  project,
  viewProjection,
  type Camera,
  type World,
} from "@/lib/gpu/worldLayout";

export type Rgb = readonly [number, number, number];

export interface WorldPalette {
  /** Sky and ground. */
  world: Rgb;
  /** Building clay. */
  clay: Rgb;
  accent: Rgb;
  signal: Rgb;
  /** Dot and shadow ink. */
  shade: Rgb;
}

export interface WorldSceneOptions {
  palette: WorldPalette;
  /** Lower resolution and fewer samples for low-memory devices. */
  lite?: boolean;
}

export interface WorldScene {
  /** Resolves once the first frame has been drawn. */
  readonly firstFrame: Promise<void>;
  readonly world: World;
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  /** Scroll story position in [0, STOPS - 1]. */
  setStory(position: number): void;
  /** Pointer in NDC (x right, y up), or null when it left the scene. */
  setPointer(point: { x: number; y: number } | null): void;
  /** A click in NDC: ripple on the ground, bounce the building under it. */
  poke(point: { x: number; y: number }): void;
  /** Buildings rise out of the ground. */
  reveal(): void;
  setPalette(palette: WorldPalette): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

const SAMPLES = 4;
const DEPTH_FORMAT = "depth24plus";

const BoxData = d.struct({
  /** x, base y, z, kind index */
  a: d.vec4f,
  /** width, height, depth, district (-1 for props) */
  b: d.vec4f,
  /** grows with its district (0 / 1), 0, 0, 0 */
  c: d.vec4f,
});

const BeamData = d.struct({
  a: d.vec4f,
  b: d.vec4f,
});

/** Mirrors the Float32Array written each frame: one mat4, then vec4s. */
const Scene = d.struct({
  viewProj: d.mat4x4f,
  world: d.vec4f,
  clay: d.vec4f,
  accent: d.vec4f,
  signal: d.vec4f,
  shade: d.vec4f,
  /** xyz: direction to the light */
  light: d.vec4f,
  /** time, 0, beam reach, 0 */
  clock: d.vec4f,
  /** activation of each district */
  focus: d.vec4f,
  /** ripple x, z, age (s), strength */
  ripple: d.vec4f,
});
const SCENE_FLOATS = 16 + 4 * 9;

/** Shared WGSL helpers, inlined into the bodies that use them. */
const FOG = /* wgsl */ `
  let ndc = in.ndc;
  let edge = length(vec2f(ndc.x * 0.82, ndc.y));
  let fog = smoothstep(0.78, 1.45, edge);
`;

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

const blendMultiply = {
  color: { srcFactor: "dst", dstFactor: "zero", operation: "add" },
  alpha: { srcFactor: "zero", dstFactor: "one", operation: "add" },
} as const;

function packBoxes(world: World): Array<{ a: d.v4f; b: d.v4f; c: d.v4f }> {
  return world.boxes.map((box) => ({
    a: d.vec4f(box.x, box.y, box.z, BOX_KINDS.indexOf(box.kind)),
    b: d.vec4f(box.w, box.h, box.d, box.district),
    c: d.vec4f(box.grow, 0, 0, 0),
  }));
}

export async function createWorldScene(
  canvas: HTMLCanvasElement,
  options: WorldSceneOptions
): Promise<WorldScene> {
  const world = buildWorld();
  const boxCount = world.boxes.length;
  const dotCount = world.dots.length;
  const beamCount = world.beams.length;

  const root = await tgpu.init();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const context = root.configureContext({ canvas, alphaMode: "opaque" });

  const boxes = root.createReadonly(
    d.arrayOf(BoxData, boxCount),
    packBoxes(world)
  );
  /** Per box: lift, rise, glow, 0. Rewritten every frame. */
  const animBuffer = root
    .createBuffer(d.arrayOf(d.vec4f, boxCount))
    .$usage("storage");
  const anim = animBuffer.as("readonly");
  const animFloats = new Float32Array(boxCount * 4);
  const dots = root.createReadonly(
    d.arrayOf(d.vec4f, dotCount),
    world.dots.map((dot) => d.vec4f(dot.x, dot.z, dot.district, dot.r))
  );
  const beams = root.createReadonly(
    d.arrayOf(BeamData, beamCount),
    world.beams.map((beam) => {
      const len = Math.hypot(
        beam.b[0] - beam.a[0],
        beam.b[1] - beam.a[1],
        beam.b[2] - beam.a[2]
      );
      return {
        a: d.vec4f(beam.a[0], beam.a[1], beam.a[2], len),
        b: d.vec4f(beam.b[0], beam.b[1], beam.b[2], 0),
      };
    })
  );
  const sceneBuffer = root.createBuffer(Scene).$usage("uniform");
  const scene = sceneBuffer.as("uniform");
  const sceneFloats = new Float32Array(SCENE_FLOATS);

  // --- 1. Ground --------------------------------------------------------
  const groundVertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex },
      out: { pos: d.builtin.position, ground: d.vec2f, ndc: d.vec2f },
    })(
      /* wgsl */ `{
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let c = corners[in.vid] * 160.0;
  let clip = scene.viewProj * vec4f(c.x, 0.0, c.y, 1.0);
  var result: Out;
  result.pos = clip;
  result.ground = c;
  result.ndc = clip.xy;
  return result;
}`
    )
    .$uses({ scene });

  const groundFragment = tgpu
    .fragmentFn({
      in: { ground: d.vec2f, ndc: d.vec2f },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  ${FOG}
  var color = scene.world.rgb;
  let age = scene.ripple.z;
  if (scene.ripple.w > 0.0 && age < 2.0) {
    let dist = length(in.ground - scene.ripple.xy);
    let radius = age * 7.0;
    let ring = exp(-pow((dist - radius) / 0.22, 2.0));
    let fade = (1.0 - age / 2.0) * scene.ripple.w;
    color = mix(color, scene.accent.rgb, ring * fade * 0.55);
  }
  return vec4f(mix(color, scene.world.rgb, fog), 1.0);
}`
    )
    .$uses({ scene });

  // --- 2. Contact shadows ----------------------------------------------
  const shadowVertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex, iid: d.builtin.instanceIndex },
      out: {
        pos: d.builtin.position,
        local: d.vec2f,
        half: d.vec2f,
        foot: d.vec2f,
        soft: d.f32,
        ndc: d.vec2f,
      },
    })(
      /* wgsl */ `{
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let box = boxes[in.iid];
  let motion = anim[in.iid];
  var result: Out;
  // Only parts standing on the ground cast a contact shadow.
  if (box.a.y > 0.2) {
    result.pos = vec4f(0.0, 0.0, -2.0, 1.0);
    return result;
  }
  var h = box.b.y * motion.y;
  let l = normalize(scene.light.xyz);
  let spill = -l.xz / l.y * h * 0.55;
  let foot = box.b.xz * 0.5;
  let half = foot + abs(spill) * 0.5;
  let soft = 0.35 + h * 0.18;
  let center = box.a.xz + spill * 0.5;
  let c = corners[in.vid] * (half + vec2f(soft));
  let p = center + c;
  let clip = scene.viewProj * vec4f(p.x, 0.004, p.y, 1.0);
  result.pos = clip;
  result.local = c;
  result.half = half;
  result.foot = (p - box.a.xz);
  result.soft = soft * motion.y;
  result.ndc = clip.xy;
  return result;
}`
    )
    .$uses({ boxes, anim, scene });

  const shadowFragment = tgpu.fragmentFn({
    in: {
      local: d.vec2f,
      half: d.vec2f,
      foot: d.vec2f,
      soft: d.f32,
      ndc: d.vec2f,
    },
    out: d.vec4f,
  })(/* wgsl */ `{
  ${FOG}
  let q = abs(in.local) - in.half;
  let sd = length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0);
  let amount = 1.0 - smoothstep(-in.soft, in.soft, sd);
  let darken = amount * 0.13 * (1.0 - fog);
  let f = 1.0 - darken;
  return vec4f(f, f, f, 1.0);
}`);

  // --- 3. Dot fields ----------------------------------------------------
  const dotVertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex, iid: d.builtin.instanceIndex },
      out: {
        pos: d.builtin.position,
        uv: d.vec2f,
        glow: d.f32,
        fade: d.f32,
        ndc: d.vec2f,
      },
    })(
      /* wgsl */ `{
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let pt = dots[in.iid];
  let district = u32(pt.z);
  let a = scene.focus[district];
  let wave = 0.5 + 0.5 * sin(pt.w * ${FIELD_RADIUS.toFixed(1)} * 2.2 - scene.clock.x * 3.4);
  let glow = a * wave;
  let size = 0.07 + 0.08 * glow;
  let p = pt.xy + corners[in.vid] * size;
  let clip = scene.viewProj * vec4f(p.x, 0.006, p.y, 1.0);
  var result: Out;
  result.pos = clip;
  result.uv = corners[in.vid];
  result.glow = glow;
  result.fade = 1.0 - smoothstep(0.55, 1.0, pt.w);
  result.ndc = clip.xy;
  return result;
}`
    )
    .$uses({ dots, scene });

  const dotFragment = tgpu
    .fragmentFn({
      in: { uv: d.vec2f, glow: d.f32, fade: d.f32, ndc: d.vec2f },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  ${FOG}
  let r = length(in.uv);
  let disc = 1.0 - smoothstep(0.7, 1.0, r);
  let color = mix(scene.shade.rgb, scene.accent.rgb, in.glow);
  let alpha = disc * in.fade * mix(0.12, 0.9, in.glow) * (1.0 - fog);
  return vec4f(color * alpha, alpha);
}`
    )
    .$uses({ scene });

  // --- 4. Boxes ---------------------------------------------------------
  const boxVertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex, iid: d.builtin.instanceIndex },
      out: {
        pos: d.builtin.position,
        normal: d.vec3f,
        worldPos: d.vec3f,
        kind: d.f32,
        glow: d.f32,
        ndc: d.vec2f,
      },
    })(
      /* wgsl */ `{
  // Six faces of a unit cube, two triangles each.
  var quad = array<vec2f, 6>(
    vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0),
    vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0)
  );
  let face = in.vid / 6u;
  let uv = quad[in.vid % 6u];
  var unit = vec3f(0.0);
  var n = vec3f(0.0);
  switch face {
    case 0u: { unit = vec3f(1.0, uv.x, uv.y); n = vec3f(1.0, 0.0, 0.0); }
    case 1u: { unit = vec3f(0.0, uv.x, uv.y); n = vec3f(-1.0, 0.0, 0.0); }
    case 2u: { unit = vec3f(uv.x, 1.0, uv.y); n = vec3f(0.0, 1.0, 0.0); }
    case 3u: { unit = vec3f(uv.x, 0.0, uv.y); n = vec3f(0.0, -1.0, 0.0); }
    case 4u: { unit = vec3f(uv.x, uv.y, 1.0); n = vec3f(0.0, 0.0, 1.0); }
    default: { unit = vec3f(uv.x, uv.y, 0.0); n = vec3f(0.0, 0.0, -1.0); }
  }
  let box = boxes[in.iid];
  let motion = anim[in.iid];
  let district = i32(box.b.w);
  var grow = 1.0;
  if (box.c.x > 0.5 && district >= 0) {
    grow = 0.4 + 0.6 * scene.focus[u32(district)];
  }
  let rise = motion.y;
  let size = vec3f(box.b.x, box.b.y * rise * grow, box.b.z);
  let base = vec3f(box.a.x - box.b.x * 0.5, box.a.y * rise + motion.x, box.a.z - box.b.z * 0.5);
  let p = base + unit * size;
  let clip = scene.viewProj * vec4f(p, 1.0);
  var result: Out;
  result.pos = clip;
  result.normal = n;
  result.worldPos = vec3f(p.x, p.y - base.y, p.z);
  result.kind = box.a.w;
  result.glow = motion.z;
  result.ndc = clip.xy;
  return result;
}`
    )
    .$uses({ boxes, anim, scene });

  const boxFragment = tgpu
    .fragmentFn({
      in: {
        normal: d.vec3f,
        worldPos: d.vec3f,
        kind: d.f32,
        glow: d.f32,
        ndc: d.vec2f,
      },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  ${FOG}
  let n = normalize(in.normal);
  let l = normalize(scene.light.xyz);
  let diffuse = max(dot(n, l), 0.0);
  // Matte clay: high ambient, a soft key light, and a little sky on tops.
  var light = 0.7 + 0.3 * diffuse + 0.08 * max(n.y, 0.0);
  let kind = u32(in.kind + 0.5);
  var base = scene.clay.rgb;
  if (kind == 2u) { base = scene.accent.rgb; light = 0.82 + 0.25 * diffuse; }
  if (kind == 3u) { base = scene.signal.rgb; light = 0.82 + 0.25 * diffuse; }
  // Ambient occlusion where walls meet the ground.
  if (abs(n.y) < 0.5) {
    light *= mix(0.84, 1.0, smoothstep(0.0, 0.9, in.worldPos.y));
  }
  var color = base * light;
  // Tower walls: rows of recessed windows.
  if (kind == 1u && abs(n.y) < 0.5) {
    let across = select(in.worldPos.x, in.worldPos.z, abs(n.x) > 0.5);
    let row = fract(in.worldPos.y * 2.4);
    let col = fract(across * 2.2);
    let pane = step(0.38, row) * step(row, 0.78) * step(0.22, col) * step(col, 0.78);
    color *= 1.0 - pane * 0.085;
  }
  color = mix(color, scene.accent.rgb, in.glow * 0.38);
  return vec4f(mix(color, scene.world.rgb, fog), 1.0);
}`
    )
    .$uses({ scene });

  // --- 5. Beams ---------------------------------------------------------
  const beamVertex = tgpu
    .vertexFn({
      in: { vid: d.builtin.vertexIndex, iid: d.builtin.instanceIndex },
      out: {
        pos: d.builtin.position,
        t: d.f32,
        side: d.f32,
        len: d.f32,
        ndc: d.vec2f,
      },
    })(
      /* wgsl */ `{
  var corners = array<vec2f, 6>(
    vec2f(0.0, -1.0), vec2f(1.0, -1.0), vec2f(0.0, 1.0),
    vec2f(0.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0)
  );
  let beam = beams[in.iid];
  let c = corners[in.vid];
  let dir = beam.b.xyz - beam.a.xyz;
  let side = normalize(cross(dir, vec3f(0.0, 1.0, 0.0)));
  let p = beam.a.xyz + dir * c.x + side * c.y * 0.05;
  let clip = scene.viewProj * vec4f(p, 1.0);
  var result: Out;
  result.pos = clip;
  result.t = c.x;
  result.side = c.y;
  result.len = beam.a.w;
  result.ndc = clip.xy;
  return result;
}`
    )
    .$uses({ beams, scene });

  const beamFragment = tgpu
    .fragmentFn({
      in: { t: d.f32, side: d.f32, len: d.f32, ndc: d.vec2f },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  ${FOG}
  let reach = scene.clock.z;
  let drawn = 1.0 - smoothstep(reach - 0.04, reach, in.t);
  let along = in.t * in.len;
  let dash = smoothstep(0.35, 0.5, fract(along * 0.7 - scene.clock.x * 1.6));
  let core = 1.0 - smoothstep(0.35, 1.0, abs(in.side));
  let alpha = core * drawn * mix(0.55, 1.0, dash) * (1.0 - fog);
  return vec4f(scene.signal.rgb * alpha, alpha);
}`
    )
    .$uses({ scene });

  const depthWrite = {
    format: DEPTH_FORMAT,
    depthWriteEnabled: true,
    depthCompare: "less",
  } as const;
  const depthRead = {
    format: DEPTH_FORMAT,
    depthWriteEnabled: false,
    depthCompare: "less-equal",
  } as const;
  const multisample = { count: SAMPLES };

  const groundPipeline = root.createRenderPipeline({
    vertex: groundVertex,
    fragment: groundFragment,
    targets: { format },
    depthStencil: depthWrite,
    multisample,
  });
  const shadowPipeline = root.createRenderPipeline({
    vertex: shadowVertex,
    fragment: shadowFragment,
    targets: { format, blend: blendMultiply },
    depthStencil: depthRead,
    multisample,
  });
  const dotPipeline = root.createRenderPipeline({
    vertex: dotVertex,
    fragment: dotFragment,
    targets: { format, blend: blendOver },
    depthStencil: depthRead,
    multisample,
  });
  const boxPipeline = root.createRenderPipeline({
    vertex: boxVertex,
    fragment: boxFragment,
    targets: { format },
    depthStencil: depthWrite,
    multisample,
  });
  const beamPipeline = root.createRenderPipeline({
    vertex: beamVertex,
    fragment: beamFragment,
    targets: { format, blend: blendOver },
    depthStencil: depthRead,
    multisample,
  });
  await Promise.all(
    [
      groundPipeline,
      shadowPipeline,
      dotPipeline,
      boxPipeline,
      beamPipeline,
    ].map((pipeline) => pipeline.initAsync())
  );

  // --- Attachments -----------------------------------------------------
  type Attachment = ReturnType<typeof makeColor>;
  function makeColor(w: number, h: number) {
    return root
      .createTexture({ size: [w, h], format, sampleCount: SAMPLES })
      .$usage("render");
  }
  function makeDepth(w: number, h: number) {
    return root
      .createTexture({
        size: [w, h],
        format: DEPTH_FORMAT,
        sampleCount: SAMPLES,
      })
      .$usage("render");
  }
  let color: Attachment | null = null;
  let depth: ReturnType<typeof makeDepth> | null = null;

  // --- State -----------------------------------------------------------
  let palette = options.palette;
  let aspect = 16 / 9;
  let story = 0;
  /** Smoothed story position, so scroll jumps still fly. */
  let shown = 0;
  let pointer: { x: number; y: number } | null = null;
  const tilt = { x: 0, y: 0 };
  let ripple = { x: 0, z: 0, age: 99, strength: 0 };
  let revealAt: number | null = null;
  let hovered = -1;
  let camera: Camera = cameraAt(world, 0, aspect);
  const viewProj = new Float32Array(16);

  // Per-group springs: lift and its velocity, plus glow.
  const lift = new Float32Array(world.groups);
  const liftVelocity = new Float32Array(world.groups);
  const glow = new Float32Array(world.groups);
  const groupDelay = new Float32Array(world.groups);
  for (const box of world.boxes) groupDelay[box.group] = box.delay;

  const pick = (point: { x: number; y: number }): number => {
    const hh = halfHeight(camera, aspect);
    let best = -1;
    let bestDistance = Infinity;
    for (const box of world.boxes) {
      if (box.h < 0.3) continue;
      const top = project(viewProj, [box.x, box.y + box.h * 0.5, box.z]);
      const radius = (Math.max(box.w, box.d, box.h * 0.6) * 0.62) / hh;
      const dx = (top[0] - point.x) * aspect;
      const dy = top[1] - point.y;
      const distance = Math.hypot(dx, dy);
      if (distance < radius && distance < bestDistance) {
        bestDistance = distance;
        best = box.group;
      }
    }
    return best;
  };

  const writeScene = (time: number) => {
    sceneFloats.set(viewProj, 0);
    const put = (offset: number, rgb: Rgb, w = 1) => {
      sceneFloats[offset] = rgb[0];
      sceneFloats[offset + 1] = rgb[1];
      sceneFloats[offset + 2] = rgb[2];
      sceneFloats[offset + 3] = w;
    };
    put(16, palette.world);
    put(20, palette.clay);
    put(24, palette.accent);
    put(28, palette.signal);
    put(32, palette.shade);
    put(36, LIGHT, 0);
    const active = activation(shown);
    sceneFloats[40] = time;
    sceneFloats[41] = 0;
    // Beams draw in while Ship is lit and stay drawn afterwards.
    sceneFloats[42] = Math.min(
      1,
      Math.max(active[2] * 1.25, shown >= 3 ? 1 : 0.18)
    );
    sceneFloats[43] = 0;
    sceneFloats.set(active, 44);
    sceneFloats[48] = ripple.x;
    sceneFloats[49] = ripple.z;
    sceneFloats[50] = ripple.age;
    sceneFloats[51] = ripple.strength;
    sceneBuffer.write(sceneFloats.buffer);
  };

  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });

  let frameId = 0;
  let running = false;
  let destroyed = false;
  let lastTime = 0;
  let elapsed = 0;
  let drewFirst = false;

  const frame = (now: number) => {
    if (!running || destroyed || !color || !depth) return;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 1 / 30) : 1 / 60;
    lastTime = now;
    elapsed += dt;

    // Ease the story position and the pointer tilt.
    shown += (story - shown) * (1 - Math.exp(-dt * 5));
    const target = pointer ?? { x: 0, y: 0 };
    tilt.x += (target.x - tilt.x) * (1 - Math.exp(-dt * 3));
    tilt.y += (target.y - tilt.y) * (1 - Math.exp(-dt * 3));
    const base = cameraAt(world, shown, aspect);
    camera = {
      ...base,
      yaw: base.yaw - tilt.x * 0.06,
      pitch: base.pitch + tilt.y * 0.035,
    };
    viewProjection(camera, aspect, viewProj);

    hovered = pointer ? pick(pointer) : -1;
    const revealT = revealAt === null ? -1 : (now - revealAt) / 1000;
    for (let g = 0; g < world.groups; g++) {
      const goal = g === hovered ? 0.32 : 0;
      const force = (goal - lift[g]!) * 160 - liftVelocity[g]! * 16;
      liftVelocity[g] = liftVelocity[g]! + force * dt;
      lift[g] = lift[g]! + liftVelocity[g]! * dt;
      glow[g] =
        glow[g]! +
        ((g === hovered ? 1 : 0) - glow[g]!) * (1 - Math.exp(-dt * 10));
    }
    for (let i = 0; i < boxCount; i++) {
      const box = world.boxes[i]!;
      const g = box.group;
      let rise = 0;
      if (revealT >= 0) {
        const t = Math.min(Math.max((revealT - groupDelay[g]!) / 0.9, 0), 1);
        // Ease out with a touch of overshoot.
        const k = 1 - t;
        rise = 1 - k * k * k + Math.sin(t * Math.PI) * 0.06;
      }
      animFloats[i * 4] = lift[g]!;
      animFloats[i * 4 + 1] = rise;
      animFloats[i * 4 + 2] = glow[g]!;
      animFloats[i * 4 + 3] = 0;
    }
    animBuffer.write(animFloats.buffer);

    ripple.age += dt;
    writeScene(elapsed);

    const encoder = root.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: color,
          resolveTarget: context,
          clearValue: [palette.world[0], palette.world[1], palette.world[2], 1],
          loadOp: "clear",
          storeOp: "discard",
        },
      ],
      depthStencilAttachment: {
        view: depth,
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      },
    });
    groundPipeline.with(pass).draw(6);
    shadowPipeline.with(pass).draw(6, boxCount);
    dotPipeline.with(pass).draw(6, dotCount);
    boxPipeline.with(pass).draw(36, boxCount);
    beamPipeline.with(pass).draw(6, beamCount);
    pass.end();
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
    world,
    resize(cssWidth, cssHeight, dpr) {
      const ratio = Math.min(dpr, options.lite ? 1.25 : 1.75);
      const w = Math.max(1, Math.round(cssWidth * ratio));
      const h = Math.max(1, Math.round(cssHeight * ratio));
      aspect = cssWidth / Math.max(1, cssHeight);
      if (canvas.width === w && canvas.height === h && color) return;
      canvas.width = w;
      canvas.height = h;
      color?.destroy();
      depth?.destroy();
      color = makeColor(w, h);
      depth = makeDepth(w, h);
    },
    setStory(position) {
      story = Math.min(Math.max(position, 0), STOPS - 1);
    },
    setPointer(point) {
      pointer = point;
    },
    poke(point) {
      const [x, z] = groundAt(camera, aspect, point.x, point.y);
      ripple = { x, z, age: 0, strength: 1 };
      const group = pick(point);
      if (group >= 0) liftVelocity[group] = liftVelocity[group]! + 5;
    },
    reveal() {
      if (revealAt === null) revealAt = performance.now();
    },
    setPalette(next) {
      palette = next;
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
