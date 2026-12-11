/**
 * The hero's clay world: a seeded, deterministic little city with four
 * districts (Plan, Build, Ship, Measure), plus the orthographic camera that
 * flies between them as the reader scrolls.
 *
 * Pure TypeScript with no browser APIs, shared by:
 * - `worldScene.ts`, the TypeGPU renderer (boxes, ground dots and beams);
 * - `WorldStill`, the server-rendered SVG picture used before WebGPU starts,
 *   without WebGPU and under reduced motion;
 * - the hero's pointer picking (project a box to the screen).
 *
 * Units are "blocks". The ground is the y = 0 plane, y points up.
 */

export type BoxKind = "clay" | "tower" | "accent" | "signal";
export const BOX_KINDS: readonly BoxKind[] = [
  "clay",
  "tower",
  "accent",
  "signal",
];

export type DistrictId = "plan" | "build" | "ship" | "measure";
export const DISTRICTS: readonly DistrictId[] = [
  "plan",
  "build",
  "ship",
  "measure",
];

export interface Box {
  /** Footprint centre. */
  x: number;
  z: number;
  /** Base height (stacked parts sit on the part below). */
  y: number;
  w: number;
  h: number;
  d: number;
  kind: BoxKind;
  /** Index into DISTRICTS, or -1 for scattered props. */
  district: number;
  /** 1: the part's height follows its district's activation. */
  grow: 0 | 1;
  /** Parts of one building share a group: they lift and rise together. */
  group: number;
  /** Seconds after the reveal starts before this group rises. */
  delay: number;
}

export interface Dot {
  x: number;
  z: number;
  district: number;
  /** Distance from the district centre, 0..1 of the field radius. */
  r: number;
}

export interface Beam {
  a: Vec3;
  b: Vec3;
}

export interface District {
  id: DistrictId;
  x: number;
  z: number;
}

export interface World {
  boxes: Box[];
  dots: Dot[];
  beams: Beam[];
  districts: District[];
  groups: number;
}

export type Vec3 = [number, number, number];

/** Camera heading: 45° gives the isometric look. */
export const YAW = Math.PI / 4;
/** Elevation of the camera above the ground plane. */
export const PITCH = 0.84;
const EYE_DISTANCE = 80;
const NEAR = 1;
const FAR = 200;

/** Screen-right and toward-the-camera directions on the ground. */
const RIGHT: [number, number] = [Math.cos(YAW), -Math.sin(YAW)];
const TOWARD: [number, number] = [Math.sin(YAW), Math.cos(YAW)];

/** Mulberry32: tiny seeded PRNG so server and client build the same city. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const along = (right: number, toward: number): [number, number] => [
  RIGHT[0] * right + TOWARD[0] * toward,
  RIGHT[1] * right + TOWARD[1] * toward,
];

/** District centres, laid out left to right across the screen. */
const DISTRICT_SPOTS: ReadonlyArray<[number, number]> = [
  along(-22, 2.5),
  along(-7.5, -2.5),
  along(7.5, 2.5),
  along(22, -2.5),
];

/** Radius of each district's dot field. */
export const FIELD_RADIUS = 5;

export function buildWorld(seed = 7): World {
  const random = seeded(seed);
  const boxes: Box[] = [];
  let group = 0;

  const districts: District[] = DISTRICTS.map((id, i) => {
    const [x, z] = DISTRICT_SPOTS[i] ?? [0, 0];
    return { id, x, z };
  });

  const delayFor = (x: number, z: number) =>
    0.15 + (Math.hypot(x, z) / 40) * 0.9 + random() * 0.18;

  const add = (
    parts: Array<Omit<Box, "group" | "delay">>,
    delay = parts[0] ? delayFor(parts[0].x, parts[0].z) : 0
  ) => {
    for (const part of parts) boxes.push({ ...part, group, delay });
    group++;
  };

  const [plan, build, ship, measure] = districts as [
    District,
    District,
    District,
    District,
  ];

  // Plan: a 3x3 grid of foundation plates (one picked out) and two huts.
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      add([
        {
          x: plan.x + (i - 1) * 2.1,
          z: plan.z + (j - 1) * 2.1,
          y: 0,
          w: 1.6,
          h: 0.14,
          d: 1.6,
          kind: i === 1 && j === 1 ? "accent" : "clay",
          district: 0,
          grow: 0,
        },
      ]);
    }
  }
  add([
    {
      x: plan.x + 3.9,
      z: plan.z - 2.2,
      y: 0,
      w: 1.2,
      h: 1.1,
      d: 1.2,
      kind: "clay",
      district: 0,
      grow: 0,
    },
  ]);
  add([
    {
      x: plan.x - 2.4,
      z: plan.z + 3.9,
      y: 0,
      w: 1.4,
      h: 0.8,
      d: 1,
      kind: "clay",
      district: 0,
      grow: 0,
    },
  ]);

  // Build: setback towers whose top floors rise while the stage is active.
  const towers: ReadonlyArray<[number, number, number]> = [
    [-2.4, -1.6, 2.2],
    [0.4, -2.6, 2.8],
    [2.6, -0.4, 1.8],
    [-1.2, 1.4, 1.6],
    [1.6, 2.2, 2.4],
  ];
  for (const [dx, dz, base] of towers) {
    const w = 1.6 + random() * 0.5;
    const d = 1.5 + random() * 0.5;
    const mid = 1 + random() * 0.8;
    add([
      {
        x: build.x + dx,
        z: build.z + dz,
        y: 0,
        w,
        h: base,
        d,
        kind: "tower",
        district: 1,
        grow: 0,
      },
      {
        x: build.x + dx,
        z: build.z + dz,
        y: base,
        w: w * 0.72,
        h: mid,
        d: d * 0.72,
        kind: "tower",
        district: 1,
        grow: 0,
      },
      {
        x: build.x + dx,
        z: build.z + dz,
        y: base + mid,
        w: w * 0.46,
        h: 0.8 + random() * 0.8,
        d: d * 0.46,
        kind: "clay",
        district: 1,
        grow: 1,
      },
    ]);
  }

  // Ship: a hub with wings and the accent block on its roof.
  add([
    {
      x: ship.x,
      z: ship.z,
      y: 0,
      w: 4.2,
      h: 1.2,
      d: 3.2,
      kind: "tower",
      district: 2,
      grow: 0,
    },
    {
      x: ship.x,
      z: ship.z,
      y: 1.2,
      w: 2.4,
      h: 1.5,
      d: 2,
      kind: "tower",
      district: 2,
      grow: 0,
    },
    {
      x: ship.x,
      z: ship.z,
      y: 2.7,
      w: 1,
      h: 0.7,
      d: 1,
      kind: "accent",
      district: 2,
      grow: 0,
    },
  ]);
  add([
    {
      x: ship.x - 3.3,
      z: ship.z + 0.4,
      y: 0,
      w: 1.6,
      h: 2,
      d: 2.6,
      kind: "tower",
      district: 2,
      grow: 0,
    },
  ]);
  add([
    {
      x: ship.x + 3.3,
      z: ship.z - 0.4,
      y: 0,
      w: 1.6,
      h: 2,
      d: 2.6,
      kind: "tower",
      district: 2,
      grow: 0,
    },
  ]);

  // Measure: a bar chart that grows while the stage is active.
  add([
    {
      x: measure.x,
      z: measure.z,
      y: 0,
      w: 9.6,
      h: 0.1,
      d: 2.6,
      kind: "clay",
      district: 3,
      grow: 0,
    },
  ]);
  const bars = [1, 1.5, 1.3, 2.1, 2.8, 3.7];
  bars.forEach((h, i) => {
    add([
      {
        x: measure.x - 3.75 + i * 1.5,
        z: measure.z,
        y: 0.1,
        w: 1,
        h,
        d: 1,
        kind: i === bars.length - 1 ? "signal" : "clay",
        district: 3,
        grow: 1,
      },
    ]);
  });

  // Props everywhere else: crates, huts and posts, kept off the districts
  // and off the beam corridor between Build and Ship.
  const blocked = (x: number, z: number) =>
    districts.some((c) => Math.hypot(x - c.x, z - c.z) < FIELD_RADIUS + 1.4);
  let placed = 0;
  for (let tries = 0; tries < 900 && placed < 70; tries++) {
    const [x, z] = along((random() - 0.5) * 78, (random() - 0.5) * 34 - 1);
    if (blocked(x, z)) continue;
    const pick = random();
    if (pick < 0.4) {
      const n = 2 + Math.floor(random() * 2);
      const parts: Array<Omit<Box, "group" | "delay">> = [];
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (random() < 0.2) continue;
          parts.push({
            x: x + i * 0.48,
            z: z + j * 0.48,
            y: 0,
            w: 0.4,
            h: 0.34 + random() * 0.12,
            d: 0.4,
            kind: "clay",
            district: -1,
            grow: 0,
          });
        }
      }
      if (parts.length) add(parts);
    } else if (pick < 0.75) {
      add([
        {
          x,
          z,
          y: 0,
          w: 0.9 + random() * 0.7,
          h: 0.55 + random() * 0.6,
          d: 0.9 + random() * 0.6,
          kind: random() < 0.5 ? "tower" : "clay",
          district: -1,
          grow: 0,
        },
      ]);
    } else {
      add([
        {
          x,
          z,
          y: 0,
          w: 0.22,
          h: 0.7 + random() * 0.6,
          d: 0.22,
          kind: "clay",
          district: -1,
          grow: 0,
        },
      ]);
    }
    placed++;
  }

  // Dot fields: a grid of discs around each district.
  const dots: Dot[] = [];
  const step = 0.62;
  districts.forEach((c, district) => {
    const n = Math.ceil(FIELD_RADIUS / step);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const dx = i * step + (j % 2 ? step / 2 : 0);
        const dz = j * step * 0.9;
        const r = Math.hypot(dx, dz) / FIELD_RADIUS;
        if (r > 1) continue;
        dots.push({ x: c.x + dx, z: c.z + dz, district, r });
      }
    }
  });

  // Beams: three lanes from the Build skyline to the Ship hub's roof.
  const beams: Beam[] = [];
  const [ux, uz] = TOWARD;
  for (const lane of [-1, 0, 1]) {
    const off = lane * 0.22;
    beams.push({
      a: [build.x + 1 + ux * off, 4.6, build.z - 1 + uz * off],
      b: [ship.x + ux * off, 3.05, ship.z + uz * off],
    });
  }

  return { boxes, dots, beams, districts, groups: group };
}

// --- Camera -----------------------------------------------------------

export interface Camera {
  /** Ground point the camera looks at. */
  tx: number;
  tz: number;
  /** Half the visible height, in blocks, for a landscape screen. */
  zoom: number;
  yaw: number;
  pitch: number;
}

/** Number of scroll stops: the overview, then one per district. */
export const STOPS = DISTRICTS.length + 1;

/**
 * Where the camera rests at a stop. Stop 0 frames the whole city; stop
 * i > 0 frames district i - 1, pushed to the right on wide screens (the
 * stepper sits on the left) and up on tall screens (it sits at the bottom).
 */
export function cameraStop(world: World, stop: number, aspect: number): Camera {
  if (stop <= 0) {
    return { tx: 0, tz: 0, zoom: 15, yaw: YAW, pitch: PITCH };
  }
  const district = world.districts[Math.min(stop, STOPS - 1) - 1];
  const zoom = 6.4;
  const x = district?.x ?? 0;
  const z = district?.z ?? 0;
  if (aspect >= 1) {
    const shift = zoom * aspect * 0.32;
    return {
      tx: x - RIGHT[0] * shift,
      tz: z - RIGHT[1] * shift,
      zoom,
      yaw: YAW,
      pitch: PITCH,
    };
  }
  const lift = zoom * 0.7;
  return {
    tx: x + TOWARD[0] * lift,
    tz: z + TOWARD[1] * lift,
    zoom,
    yaw: YAW,
    pitch: PITCH,
  };
}

const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** The camera at a continuous stop position `s` in [0, STOPS - 1]. */
export function cameraAt(world: World, s: number, aspect: number): Camera {
  const clamped = Math.min(Math.max(s, 0), STOPS - 1);
  const i = Math.min(Math.floor(clamped), STOPS - 2);
  const t = smoother(clamped - i);
  const a = cameraStop(world, i, aspect);
  const b = cameraStop(world, i + 1, aspect);
  // Pull back mid-flight so long hops read as a fly-over, not a slide.
  const hop = Math.sin(Math.PI * t) * (i === 0 ? 0 : 1.6);
  return {
    tx: a.tx + (b.tx - a.tx) * t,
    tz: a.tz + (b.tz - a.tz) * t,
    zoom: a.zoom + (b.zoom - a.zoom) * t + hop,
    yaw: a.yaw + (b.yaw - a.yaw) * t,
    pitch: a.pitch + (b.pitch - a.pitch) * t,
  };
}

/**
 * How lit each district is at stop position `s`: 1 while the camera rests
 * on it, easing to 0 one stop away.
 */
export function activation(s: number): [number, number, number, number] {
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const t = Math.max(0, 1 - Math.abs(s - (i + 1)));
    out[i] = t * t * (3 - 2 * t);
  }
  return out;
}

/** Visible half-height: tall screens widen the view so the city still fits. */
export function halfHeight(camera: Camera, aspect: number): number {
  return camera.zoom * Math.max(1, 0.78 / aspect);
}

export interface Basis {
  /** Unit vector from the target to the eye. */
  back: Vec3;
  right: Vec3;
  up: Vec3;
}

export function basis(yaw: number, pitch: number): Basis {
  const c = Math.cos(pitch);
  const back: Vec3 = [c * Math.sin(yaw), Math.sin(pitch), c * Math.cos(yaw)];
  const len = Math.hypot(back[2], back[0]);
  const right: Vec3 = [back[2] / len, 0, -back[0] / len];
  const up: Vec3 = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  return { back, right, up };
}

/**
 * Orthographic view-projection, column-major (WebGPU / WGSL layout), with
 * clip-space depth in [0, 1].
 */
export function viewProjection(
  camera: Camera,
  aspect: number,
  out: Float32Array = new Float32Array(16)
): Float32Array {
  const { back, right, up } = basis(camera.yaw, camera.pitch);
  const hh = halfHeight(camera, aspect);
  const hw = hh * aspect;
  const eye: Vec3 = [
    camera.tx + back[0] * EYE_DISTANCE,
    back[1] * EYE_DISTANCE,
    camera.tz + back[2] * EYE_DISTANCE,
  ];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const range = FAR - NEAR;
  // Rows of the matrix, then written column by column.
  const rows = [
    [right[0] / hw, right[1] / hw, right[2] / hw, -dot(right, eye) / hw],
    [up[0] / hh, up[1] / hh, up[2] / hh, -dot(up, eye) / hh],
    [
      -back[0] / range,
      -back[1] / range,
      -back[2] / range,
      (dot(back, eye) - NEAR) / range,
    ],
    [0, 0, 0, 1],
  ];
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] = rows[row]?.[col] ?? 0;
    }
  }
  return out;
}

/** World point → normalised device coordinates (x right, y up, z depth). */
export function project(m: Float32Array, p: Vec3): Vec3 {
  const x = m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!;
  const y = m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!;
  const z = m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!;
  return [x, y, z];
}

/**
 * Where a point on the screen (NDC) meets the ground, for click ripples.
 */
export function groundAt(
  camera: Camera,
  aspect: number,
  ndcX: number,
  ndcY: number
): [number, number] {
  const { back, right, up } = basis(camera.yaw, camera.pitch);
  const hh = halfHeight(camera, aspect);
  const hw = hh * aspect;
  const px = camera.tx + right[0] * ndcX * hw + up[0] * ndcY * hh;
  const py = right[1] * ndcX * hw + up[1] * ndcY * hh;
  const pz = camera.tz + right[2] * ndcX * hw + up[2] * ndcY * hh;
  const t = py / back[1];
  return [px - back[0] * t, pz - back[2] * t];
}

/** Direction the light comes from (normalised in the shaders). */
export const LIGHT: Vec3 = [-0.45, 0.85, 0.35];

// --- SVG still ----------------------------------------------------------

export type FaceShade = "top" | "left" | "right";

export interface StillFace {
  points: string;
  kind: BoxKind;
  shade: FaceShade;
}

export interface Still {
  width: number;
  height: number;
  shadows: string[];
  faces: StillFace[];
  beams: Array<[number, number, number, number]>;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The overview camera's picture as SVG polygons: each box's top and its
 * two camera-facing sides, painted back to front, plus soft footprint
 * shadows and the beams. Coordinates are rounded so server and client
 * render identical markup.
 */
export function buildStill(world: World, width: number, height: number): Still {
  const aspect = width / height;
  const camera = cameraStop(world, 0, aspect);
  const m = viewProjection(camera, aspect);
  const toScreen = (p: Vec3): [number, number] => {
    const [x, y] = project(m, p);
    return [r1(((x + 1) / 2) * width), r1(((1 - y) / 2) * height)];
  };
  const poly = (pts: Vec3[]) => pts.map((p) => toScreen(p).join(",")).join(" ");

  const sorted = [...world.boxes].sort((a, b) => {
    const da = project(m, [a.x, a.y + a.h / 2, a.z])[2];
    const db = project(m, [b.x, b.y + b.h / 2, b.z])[2];
    return db - da;
  });

  const faces: StillFace[] = [];
  const shadows: string[] = [];
  const [lx, ly, lz] = LIGHT;
  for (const box of sorted) {
    const x0 = box.x - box.w / 2;
    const x1 = box.x + box.w / 2;
    const z0 = box.z - box.d / 2;
    const z1 = box.z + box.d / 2;
    // Grown parts are drawn at their resting (half-grown) height.
    const h = box.grow ? box.h * 0.55 : box.h;
    const y0 = box.y;
    const y1 = box.y + h;
    if (y0 < 0.01) {
      const sx = (-lx / ly) * h * 0.55;
      const sz = (-lz / ly) * h * 0.55;
      shadows.push(
        poly([
          [x0, 0, z0],
          [x1 + Math.max(sx, 0), 0, z0 + Math.min(sz, 0)],
          [x1 + sx, 0, z1 + sz],
          [x0 + Math.min(sx, 0), 0, z1 + Math.max(sz, 0)],
        ])
      );
    }
    faces.push({
      kind: box.kind,
      shade: "left",
      points: poly([
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ]),
    });
    faces.push({
      kind: box.kind,
      shade: "right",
      points: poly([
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
      ]),
    });
    faces.push({
      kind: box.kind,
      shade: "top",
      points: poly([
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ]),
    });
  }

  const beams = world.beams.map((beam) => {
    const [ax, ay] = toScreen(beam.a);
    const [bx, by] = toScreen(beam.b);
    return [ax, ay, bx, by] as [number, number, number, number];
  });

  return { width, height, shadows, faces, beams };
}
