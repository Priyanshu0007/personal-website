/**
 * The hero's clay world, rendered with TypeGPU (WebGPU).
 *
 * One 4x MSAA pass with a depth buffer draws, in order:
 * 1. the ground plane (with the click ripple);
 * 2. soft contact shadows, multiplied onto the ground;
 * 3. the dot fields around each district, pulsing while it is active;
 * 4. every box of the factory, lit like matte clay, rising out of the
 *    ground on reveal and lifting on hover. Belt surfaces scroll, products
 *    ride the belts, the robot arm presses, the project block's pose comes
 *    from the story each frame, and the users' houses glow once the
 *    release reaches them;
 * 5. the beams: the arc from Measure back to Plan (faint until the block
 *    reaches Measure) and the release beams from Ship, with flowing dashes,
 *    and the Measure lighthouse's two lights sweeping round its lantern.
 *
 * The camera, district activation and scene come from `worldLayout.ts`,
 * which the SVG still shares, so both show the same city.
 *
 * While the story, the pointer, a ripple or the reveal is moving, every
 * screen refresh is drawn. With only the belts and lights left, it drops to
 * ~30fps (`pacing.ts`).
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
  BELT_SPEED,
  LIGHT_TRACK,
  RELEASE_TRACK,
  STOPS,
  activation,
  buildWorld,
  cameraAt,
  groundAt,
  halfHeight,
  hoverable,
  project,
  projectAt,
  returnReach,
  viewProjection,
  type Camera,
  type World,
} from "@/lib/gpu/worldLayout";
import { shouldDraw } from "@/lib/gpu/pacing";
import { heroRatio } from "@/lib/gpu/resolution";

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
  /**
   * Buildings rise out of the ground. With `instant`, they are standing from
   * the next frame: for when no intro loader is covering the scene.
   */
  reveal(instant?: boolean): void;
  setPalette(palette: WorldPalette): void;
  /** Called after each frame's camera is set, e.g. to place labels. */
  setFrameListener(listener: ((viewProj: Float32Array) => void) | null): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

const SAMPLES = 4;
const DEPTH_FORMAT = "depth24plus";
/** How far a building lifts under the pointer. */
const HOVER_LIFT = 0.32;
/** How long one building takes to rise on the reveal. */
const RISE_SECONDS = 0.9;
/** How long a click's ripple lasts. */
const RIPPLE_SECONDS = 2;

const BoxData = d.struct({
  /** x, base y, z, kind index */
  a: d.vec4f,
  /** width, height, depth, district (-1 for props) */
  b: d.vec4f,
  /** grows with its district, lights up on release, moves with the story,
   * mode (0 still, 1 product, 2 press, 3 belt) */
  c: d.vec4f,
  /** product: run end x, z, phase, runs per second; belt: direction, speed */
  e: d.vec4f,
});

const BeamData = d.struct({
  /** start, segment length */
  a: d.vec4f,
  /** end, track */
  b: d.vec4f,
  /** share of the track where the segment starts and ends; light only:
   * lamp box index, starting heading */
  c: d.vec4f,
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
  /** time, houses lit, release reach, beacon */
  clock: d.vec4f,
  /** activation of each district */
  focus: d.vec4f,
  /** ripple x, z, age (s), strength */
  ripple: d.vec4f,
  /** project block: x, base y, z, 0 */
  mover: d.vec4f,
  /** project block: width, height, depth, 0 */
  moverSize: d.vec4f,
  /** how far the arc back to Plan is drawn, 0, 0, 0 */
  reach: d.vec4f,
});
const SCENE_FLOATS = 16 + 4 * 12;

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

function packBoxes(
  world: World
): Array<{ a: d.v4f; b: d.v4f; c: d.v4f; e: d.v4f }> {
  return world.boxes.map((box) => {
    const kind = BOX_KINDS.indexOf(box.kind);
    const flags = [box.grow, box.lit ? 1 : 0, box.moves ? 1 : 0] as const;
    const b = d.vec4f(box.w, box.h, box.d, box.district);
    if (box.flow) {
      const { ax, az, bx, bz, phase, rate } = box.flow;
      return {
        a: d.vec4f(ax, box.y, az, kind),
        b,
        c: d.vec4f(...flags, 1),
        e: d.vec4f(bx, bz, phase, rate),
      };
    }
    const mode = box.pump ? 2 : box.belt ? 3 : 0;
    const [dx, dz] = box.belt ?? [0, 0];
    return {
      a: d.vec4f(box.x, box.y, box.z, kind),
      b,
      c: d.vec4f(...flags, mode),
      e: d.vec4f(dx, dz, BELT_SPEED, 0),
    };
  });
}

/**
 * WGSL: where box `box` is and how big, after the story (project block),
 * the belts (products) and the robot arm (press) have moved it. Expects
 * `box` and `scene` in scope; declares `origin` and `dims`.
 */
const PLACE = /* wgsl */ `
  var origin = box.a.xyz;
  var dims = box.b.xyz;
  let mode = u32(box.c.w + 0.5);
  if (box.c.z > 0.5) {
    origin = scene.mover.xyz;
    dims = scene.moverSize.xyz;
  }
  if (mode == 1u) {
    let f = fract(box.e.z + scene.clock.x * box.e.w);
    origin = vec3f(mix(box.a.x, box.e.x, f), box.a.y, mix(box.a.z, box.e.y, f));
    let scaleIn = smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.88, 1.0, f));
    // Products make way for the project block riding the same belt, so it
    // never drives through one (their tops fought over the same pixels).
    let clearance = smoothstep(0.9, 1.6, distance(origin.xz, scene.mover.xz));
    dims = dims * scaleIn * clearance;
  }
  if (mode == 2u) {
    origin.y = origin.y - abs(sin(scene.clock.x * 2.4)) * 0.3;
  }
`;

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
        b: d.vec4f(beam.b[0], beam.b[1], beam.b[2], beam.track),
        c: d.vec4f(beam.from, beam.to, beam.lamp ?? 0, beam.heading ?? 0),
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
  if (scene.ripple.w > 0.0 && age < ${RIPPLE_SECONDS.toFixed(1)}) {
    let dist = length(in.ground - scene.ripple.xy);
    let radius = age * 7.0;
    let ring = exp(-pow((dist - radius) / 0.22, 2.0));
    let fade = (1.0 - age / ${RIPPLE_SECONDS.toFixed(1)}) * scene.ripple.w;
    color = mix(color, scene.accent.rgb, ring * fade * 0.55);
  }
  // Beacon: rings spreading from the project block while it sits at Plan.
  if (scene.clock.w > 0.0) {
    let dist = length(in.ground - scene.mover.xz) - 1.0;
    let phase = fract(scene.clock.x * 0.55);
    let ring = exp(-pow((dist - phase * 2.6) / 0.16, 2.0)) * step(0.0, dist);
    color = mix(color, scene.accent.rgb, ring * (1.0 - phase) * 0.6 * scene.clock.w);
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
  ${PLACE}
  var result: Out;
  // Only parts standing on the ground cast a contact shadow.
  if (origin.y > 0.2) {
    result.pos = vec4f(0.0, 0.0, -2.0, 1.0);
    return result;
  }
  var h = dims.y * motion.y;
  let l = normalize(scene.light.xyz);
  let spill = -l.xz / l.y * h * 0.55;
  let foot = dims.xz * 0.5;
  let half = foot + abs(spill) * 0.5;
  let soft = 0.35 + h * 0.18;
  let center = origin.xz + spill * 0.5;
  let c = corners[in.vid] * (half + vec2f(soft));
  let p = center + c;
  let clip = scene.viewProj * vec4f(p.x, 0.004, p.y, 1.0);
  result.pos = clip;
  result.local = c;
  result.half = half;
  result.foot = (p - origin.xz);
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
        belt: d.vec3f,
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
  ${PLACE}
  let rise = motion.y;
  let size = vec3f(dims.x, dims.y * rise * grow, dims.z);
  let base = vec3f(origin.x - dims.x * 0.5, origin.y * rise + motion.x, origin.z - dims.z * 0.5);
  let p = base + unit * size;
  let clip = scene.viewProj * vec4f(p, 1.0);
  var result: Out;
  result.pos = clip;
  result.normal = n;
  result.worldPos = vec3f(p.x, p.y - base.y, p.z);
  result.kind = box.a.w;
  // Users' houses glow once the release reaches them.
  result.glow = max(motion.z, box.c.y * scene.clock.y * 1.5);
  result.belt = select(vec3f(0.0), box.e.xyz, mode == 3u);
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
        belt: d.vec3f,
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
  // The lighthouse lantern: a warm light, breathing as it turns.
  if (kind == 5u) {
    base = mix(scene.signal.rgb, vec3f(1.0, 0.97, 0.9), 0.62);
    light = 1.08 + 0.08 * sin(scene.clock.x * 2.6);
  }
  // Belt: a darker rubber top with slats scrolling the way it runs.
  if (kind == 4u && n.y > 0.5) {
    base = mix(scene.clay.rgb, scene.shade.rgb, 0.5);
    let run = dot(in.worldPos.xz, in.belt.xy);
    let slat = smoothstep(0.42, 0.5, fract(run * 2.2 - scene.clock.x * in.belt.z * 2.2));
    base *= 1.0 - slat * 0.16;
  }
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
  color = mix(color, scene.accent.rgb, min(in.glow * 0.38, 0.72));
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
        u: d.f32,
        side: d.f32,
        along: d.f32,
        track: d.f32,
        shine: d.f32,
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
  var startPos = beam.a.xyz;
  var dir = beam.b.xyz - beam.a.xyz;
  var halfWidth = 0.06;
  var shine = 1.0;
  if (u32(beam.b.w + 0.5) == ${LIGHT_TRACK}u) {
    // The lighthouse light: it turns round the lantern, rides the tower
    // when it lifts, and widens as it reaches out.
    let lampMotion = anim[u32(beam.c.z + 0.5)];
    startPos.y = startPos.y * lampMotion.y + lampMotion.x;
    let heading = beam.c.w + scene.clock.x * 0.8;
    let flat = length(dir.xz);
    dir = vec3f(cos(heading) * flat, dir.y, sin(heading) * flat);
    halfWidth = mix(0.12, 1.25, c.x);
    shine = lampMotion.y;
  }
  let side = normalize(cross(dir, vec3f(0.0, 1.0, 0.0)));
  let p = startPos + dir * c.x + side * c.y * halfWidth;
  let clip = scene.viewProj * vec4f(p, 1.0);
  let span = max(beam.c.y - beam.c.x, 0.0001);
  let u = beam.c.x + c.x * span;
  var result: Out;
  result.pos = clip;
  result.u = u;
  result.side = c.y;
  result.along = u / span * beam.a.w;
  result.track = beam.b.w;
  result.shine = shine;
  result.ndc = clip.xy;
  return result;
}`
    )
    .$uses({ beams, scene, anim });

  const beamFragment = tgpu
    .fragmentFn({
      in: {
        u: d.f32,
        side: d.f32,
        along: d.f32,
        track: d.f32,
        shine: d.f32,
        ndc: d.vec2f,
      },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  ${FOG}
  let track = u32(in.track + 0.5);
  if (track == ${LIGHT_TRACK}u) {
    // A soft cone of warm light, fading as it reaches out; brighter while
    // Measure is the stop on screen.
    let cone = 1.0 - smoothstep(0.0, 1.0, abs(in.side));
    let fade = pow(1.0 - in.u, 1.4);
    let glare = in.shine * cone * fade * (0.3 + 0.4 * scene.focus.w);
    let lightAlpha = glare * (1.0 - fog);
    let warm = mix(scene.signal.rgb, vec3f(1.0, 0.97, 0.9), 0.62);
    return vec4f(warm * lightAlpha, lightAlpha);
  }
  let isRelease = track == ${RELEASE_TRACK}u;
  var reach = scene.clock.z;
  if (!isRelease) { reach = scene.reach.x; }
  let drawn = 1.0 - smoothstep(reach - 0.02, reach, in.u);
  let dash = smoothstep(0.35, 0.5, fract(in.along * 0.7 - scene.clock.x * 1.6));
  let core = 1.0 - smoothstep(0.35, 1.0, abs(in.side));
  var tint = scene.accent.rgb;
  // Until it draws, the way back shows as a faint dotted route.
  var strength = drawn * mix(0.55, 1.0, dash) + (1.0 - drawn) * dash * 0.3;
  if (isRelease) {
    tint = scene.signal.rgb;
    strength = drawn * mix(0.55, 1.0, dash);
  }
  let alpha = core * strength * (1.0 - fog);
  return vec4f(tint * alpha, alpha);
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
  let frameListener: ((viewProj: Float32Array) => void) | null = null;
  let camera: Camera = cameraAt(world, 0, aspect);
  const viewProj = new Float32Array(16);

  // Per-group springs: lift and its velocity, plus glow.
  const lift = new Float32Array(world.groups);
  const liftVelocity = new Float32Array(world.groups);
  const glow = new Float32Array(world.groups);
  const groupDelay = new Float32Array(world.groups);
  for (const box of world.boxes) groupDelay[box.group] = box.delay;
  /** How long the whole reveal takes, ms. */
  const revealMs = (Math.max(...groupDelay) + RISE_SECONDS) * 1000;

  const pick = (point: { x: number; y: number }): number => {
    const hh = halfHeight(camera, aspect);
    let best = -1;
    let bestDistance = Infinity;
    for (const box of world.boxes) {
      if (!hoverable(box)) continue;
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
    const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
    // The release beams fire as the block lands on the Ship roof; the
    // houses light up as they arrive, and stay lit.
    const release = clamp01((shown - 2.6) / 0.3);
    sceneFloats[40] = time;
    sceneFloats[41] = clamp01((release - 0.75) / 0.25);
    sceneFloats[42] = release;
    // The beacon marks the block while it waits at Plan.
    sceneFloats[43] = 1 - clamp01((shown - 1.05) / 0.35);
    sceneFloats.set(activation(shown), 44);
    sceneFloats[48] = ripple.x;
    sceneFloats[49] = ripple.z;
    sceneFloats[50] = ripple.age;
    sceneFloats[51] = ripple.strength;
    const pose = projectAt(world, shown);
    sceneFloats[52] = pose.x;
    sceneFloats[53] = pose.y;
    sceneFloats[54] = pose.z;
    sceneFloats[55] = 0;
    sceneFloats[56] = pose.w;
    sceneFloats[57] = pose.h;
    sceneFloats[58] = pose.d;
    sceneFloats[59] = 0;
    sceneFloats[60] = returnReach(shown);
    sceneFloats[61] = 0;
    sceneFloats[62] = 0;
    sceneFloats[63] = 0;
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

  /** Nothing is answering the visitor: only belts, dots and lights move. */
  const isCalm = (now: number) => {
    const near = (a: number, b: number) => Math.abs(a - b) < 0.002;
    if (!near(story, shown) || ripple.age < RIPPLE_SECONDS) return false;
    if (revealAt !== null && now - revealAt < revealMs) return false;
    if (!near(pointer?.x ?? 0, tilt.x) || !near(pointer?.y ?? 0, tilt.y)) {
      return false;
    }
    for (let g = 0; g < world.groups; g++) {
      if (!near(lift[g]!, g === hovered ? HOVER_LIFT : 0)) return false;
      if (!near(liftVelocity[g]!, 0)) return false;
    }
    return true;
  };

  const frame = (now: number) => {
    if (!running || destroyed || !color || !depth) return;
    frameId = requestAnimationFrame(frame);
    if (!shouldDraw(now, lastTime, isCalm(now))) return;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 1 / 20) : 1 / 60;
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
    frameListener?.(viewProj);

    hovered = pointer ? pick(pointer) : -1;
    const revealT = revealAt === null ? -1 : (now - revealAt) / 1000;
    for (let g = 0; g < world.groups; g++) {
      const goal = g === hovered ? HOVER_LIFT : 0;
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
        const t = Math.min(
          Math.max((revealT - groupDelay[g]!) / RISE_SECONDS, 0),
          1
        );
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
  };

  return {
    firstFrame,
    world,
    resize(cssWidth, cssHeight, dpr) {
      const ratio = heroRatio({
        dpr,
        width: cssWidth,
        height: cssHeight,
        lite: options.lite,
      });
      const w = Math.max(1, Math.round(cssWidth * ratio));
      const h = Math.max(1, Math.round(cssHeight * ratio));
      aspect = cssWidth / Math.max(1, cssHeight);
      if (canvas.width === w && canvas.height === h && color) return;
      canvas.width = w;
      canvas.height = h;
      // Resizing blanks the canvas, so the next refresh has to draw.
      lastTime = 0;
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
    reveal(instant = false) {
      if (revealAt === null) revealAt = instant ? -Infinity : performance.now();
    },
    setPalette(next) {
      palette = next;
    },
    setFrameListener(listener) {
      frameListener = listener;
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
