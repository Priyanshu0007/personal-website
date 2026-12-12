/**
 * The hero's clay world: a small factory production line with four
 * stations (Plan, Build, Ship, Measure) joined by conveyor belts, plus the
 * orthographic camera that flies between them as the reader scrolls.
 *
 * Products stream along the belts the whole time: flat plans leave the
 * Plan table, come out of Build as blocks and roll through Ship to Measure.
 * One blue block, "the project", rides the line with the camera: a plan on
 * the blueprint table, built into a block under the robot arm, shipped to
 * the users' houses (which light up), then checked at Measure, whose arc
 * feeds back to Plan.
 *
 * Pure TypeScript with no browser APIs, shared by:
 * - `worldScene.ts`, the TypeGPU renderer (boxes, ground dots and beams);
 * - `WorldStill`, the server-rendered SVG picture used before WebGPU starts,
 *   without WebGPU and under reduced motion;
 * - the hero's pointer picking (project a box to the screen).
 *
 * Units are "blocks". The ground is the y = 0 plane, y points up.
 */

export type BoxKind = "clay" | "tower" | "accent" | "signal" | "belt" | "lamp";
export const BOX_KINDS: readonly BoxKind[] = [
  "clay",
  "tower",
  "accent",
  "signal",
  "belt",
  "lamp",
];

export type DistrictId = "plan" | "build" | "ship" | "measure";
export const DISTRICTS: readonly DistrictId[] = [
  "plan",
  "build",
  "ship",
  "measure",
];

/** A product riding a belt: from a to b, looping. */
export interface Flow {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Where along the run it is at time 0, 0..1. */
  phase: number;
  /** Runs per second. */
  rate: number;
}

export interface Box {
  /** Footprint centre (for a product: where it is at time 0). */
  x: number;
  z: number;
  /** Base height (stacked parts sit on the part below). */
  y: number;
  w: number;
  h: number;
  d: number;
  kind: BoxKind;
  /** Index into DISTRICTS, or -1 for props. */
  district: number;
  /** 1: the part's height follows its district's activation. */
  grow: 0 | 1;
  /** Parts of one machine share a group: they lift and rise together. */
  group: number;
  /** Seconds after the reveal starts before this group rises. */
  delay: number;
  /** A user's house: lights up once the project ships. */
  lit?: true;
  /** The project block: the scene moves it along the line. */
  moves?: true;
  /** A product riding a belt. */
  flow?: Flow;
  /** A belt surface, running this way (unit x, z) at BELT_SPEED. */
  belt?: [number, number];
  /** The robot arm's tool: it presses up and down. */
  pump?: true;
  /** Part of the Measure lighthouse. */
  beacon?: true;
}

export interface Dot {
  x: number;
  z: number;
  district: number;
  /** Distance from the station centre, 0..1 of the field radius. */
  r: number;
}

/** The arc from Measure back to Plan. */
export const RETURN_TRACK = 0;
/** The release beams from Ship to the users' houses. */
export const RELEASE_TRACK = 1;
/** The lighthouse's sweeping lights at Measure. */
export const LIGHT_TRACK = 2;

export interface Beam {
  a: Vec3;
  b: Vec3;
  /** RETURN_TRACK, RELEASE_TRACK or LIGHT_TRACK. */
  track: number;
  /** Share of the track's length where this segment starts and ends. */
  from: number;
  to: number;
  /**
   * LIGHT_TRACK only: the lamp's index in `boxes` (the light rides it when
   * the lighthouse lifts) and the heading the light starts at, in radians.
   * The scene turns it around the lamp; `b` only gives its reach and drop.
   */
  lamp?: number;
  heading?: number;
}

export interface District {
  id: DistrictId;
  x: number;
  z: number;
  /** Where the floating label points: just above the tallest part. */
  label: Vec3;
}

/** Where the project block rests at a stage, and its shape there. */
export interface Pose {
  x: number;
  /** Base height. */
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export interface World {
  boxes: Box[];
  dots: Dot[];
  beams: Beam[];
  districts: District[];
  /** The project block's pose at Plan, Build, Ship and Measure. */
  rests: Pose[];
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

/** Distance between neighbouring stations along the line. */
const LEG = 14;
/**
 * Station centres. The belts run along the world axes, which the isometric
 * camera shows as diagonals, so the line zigzags left to right across the
 * screen: Plan (+x) Build (-z) Ship (+x) Measure.
 */
const STATION_SPOTS: ReadonlyArray<[number, number]> = [
  [-LEG, LEG / 2],
  [0, LEG / 2],
  [0, -LEG / 2],
  [LEG, -LEG / 2],
];

/** Radius of each station's dot field. */
export const FIELD_RADIUS = 5;
/** Half the side of a station's platform. */
const PAD = 2.2;
/** Height of the platforms and belt surfaces: what products stand on. */
export const DECK = 0.5;
/** Belt speed, blocks per second. */
export const BELT_SPEED = 0.9;
/** Width of a belt. */
const BELT_WIDTH = 1.4;
/** Thickness of a belt. */
const BELT_THICK = 0.22;
/**
 * How far a belt's surface sits below the platform tops. The belts run a
 * little under the platforms they connect; level with them, the two tops
 * fought over the same pixels at every joint and the seam flickered.
 */
const BELT_DROP = 0.04;

/** How far the lighthouse's light reaches. */
const LIGHT_REACH = 7.5;

/** Height and bow of the arc from Measure back to Plan. */
const RETURN_HOP = 5;
const RETURN_BOW = 9;
const ARC_SEGMENTS = 24;

const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);

/** A product's size along its run: it grows in leaving a station and shrinks into the next. */
export function flowScale(f: number): number {
  const s = (t: number) => t * t * (3 - 2 * t);
  return s(clamp01(f / 0.12)) * s(clamp01((1 - f) / 0.12));
}

/**
 * How far below the platform tops something resting at (x, z) sits: 0 on a
 * platform, BELT_DROP out on a belt, easing down over the lip between them.
 */
export function deckDropAt(x: number, z: number): number {
  let outside = Infinity;
  for (const [sx, sz] of STATION_SPOTS) {
    const d = Math.max(Math.abs(x - sx), Math.abs(z - sz)) - PAD;
    outside = Math.min(outside, d);
  }
  return BELT_DROP * clamp01(outside / 0.3);
}

/** Centre of the block at a pose. */
const centre = (pose: Pose): Vec3 => [pose.x, pose.y + pose.h / 2, pose.z];

/**
 * A point on the arc from Measure back to Plan at `u` in [0, 1]. It bows
 * away from the camera, behind the line, so the loop reads as a ring.
 */
export function returnPoint(rests: Pose[], u: number): Vec3 {
  const from = rests[rests.length - 1];
  const to = rests[0];
  if (!from || !to) return [0, 0, 0];
  const a = centre(from);
  const b = centre(to);
  const lift = Math.sin(Math.PI * u);
  return [
    a[0] + (b[0] - a[0]) * u - TOWARD[0] * lift * RETURN_BOW,
    a[1] + (b[1] - a[1]) * u + lift * RETURN_HOP,
    a[2] + (b[2] - a[2]) * u - TOWARD[1] * lift * RETURN_BOW,
  ];
}

/** How far the arc back to Plan is drawn: it draws as the block reaches Measure. */
export function returnReach(s: number): number {
  return smoother(clamp01((s - 3.45) / 0.55));
}

/**
 * The project block at story position `s`: a flat plan on the Plan table
 * until the camera leaves Plan, then it rides the belts from station to
 * station in step with the camera, turning into a block as it reaches the
 * robot arm in Build.
 */
export function projectAt(world: World, s: number): Pose {
  const { rests } = world;
  const last = rests.length - 1;
  const clamped = Math.min(Math.max(s, 1), last + 1);
  const i = Math.min(Math.floor(clamped) - 1, last - 1);
  const u = smoother(clamped - 1 - i);
  const from = rests[i];
  const to = rests[i + 1];
  if (!from || !to) return rests[0] ?? { x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 };
  const form = i === 0 ? smoother(clamp01((u - 0.72) / 0.28)) : 1;
  const start = i === 0 ? from : to;
  const x = from.x + (to.x - from.x) * u;
  const z = from.z + (to.z - from.z) * u;
  return {
    x,
    // Down onto the belt between stations, which runs just below the decks.
    y: from.y + (to.y - from.y) * u - deckDropAt(x, z),
    z,
    w: start.w + (to.w - start.w) * form,
    h: start.h + (to.h - start.h) * form,
    d: start.d + (to.d - start.d) * form,
  };
}

/**
 * Whether a box lifts under the pointer: machines, houses and pallets do.
 * The deck (platforms, belts and their legs) stays put, or a platform the
 * camera flies past under a resting cursor would jump and swallow the
 * project block; products, the project and the press move on their own.
 */
export function hoverable(box: Box): boolean {
  if (box.h < 0.3 || box.y + box.h <= DECK + 0.05) return false;
  return !box.flow && !box.moves && !box.pump;
}

type Part = Omit<Box, "group" | "delay">;

/** A box with the usual defaults: clay, standing on the ground. */
function part(
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  extra: Partial<Part> = {}
): Part {
  return { x, z, y: 0, w, h, d, kind: "clay", district: -1, grow: 0, ...extra };
}

export function buildWorld(seed = 7): World {
  const random = seeded(seed);
  const boxes: Box[] = [];
  let group = 0;

  const spots = DISTRICTS.map((id, i) => {
    const [x, z] = STATION_SPOTS[i] ?? [0, 0];
    return { id, x, z };
  });

  const delayFor = (x: number, z: number) =>
    0.15 + (Math.hypot(x, z) / 30) * 0.9 + random() * 0.18;

  const add = (
    parts: Part[],
    delay = parts[0] ? delayFor(parts[0].x, parts[0].z) : 0
  ) => {
    for (const p of parts) boxes.push({ ...p, group, delay });
    group++;
  };

  const [plan, build, ship, measure] = spots as [
    (typeof spots)[number],
    (typeof spots)[number],
    (typeof spots)[number],
    (typeof spots)[number],
  ];

  const cube = 1.1;
  // Where the project block rests at each station: a plan on the Plan
  // table, then a block under the arm, at the dispatch and at the scanner.
  const rests: Pose[] = [
    { x: plan.x, y: DECK, z: plan.z, w: 1, h: 0.1, d: 1 },
    { x: build.x, y: DECK, z: build.z, w: cube, h: cube, d: cube },
    { x: ship.x, y: DECK, z: ship.z, w: cube, h: cube, d: cube },
    { x: measure.x, y: DECK, z: measure.z, w: cube, h: cube, d: cube },
  ];

  // Station platforms.
  spots.forEach((spot, i) => {
    add([part(spot.x, spot.z, PAD * 2, DECK, PAD * 2, { district: i })]);
  });

  // Plan: a blueprint table, a grid of drawings (the project is the middle
  // one), and a screen at the back.
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      if (i === 0 && j === 0) continue;
      add([
        part(plan.x + i * 1.25, plan.z + j * 1.25, 0.95, 0.06, 0.95, {
          y: DECK,
          district: 0,
        }),
      ]);
    }
  }
  add([
    part(plan.x - 1.75, plan.z - 0.2, 0.2, 1.1, 1.5, { y: DECK, district: 0 }),
    part(plan.x - 1.75, plan.z - 0.2, 0.3, 0.2, 0.3, { y: DECK, district: 0 }),
  ]);

  // Build: a robot arm over the station, its tool pressing the product,
  // and an exhaust stack in the back corner, between the belts.
  const armY = 2.9;
  add([
    part(build.x + 1.6, build.z, 0.9, 0.35, 0.9, { y: DECK, district: 1 }),
    part(build.x + 1.6, build.z, 0.36, armY - DECK, 0.36, {
      y: DECK,
      district: 1,
    }),
    part(build.x + 0.7, build.z, 2.2, 0.34, 0.34, { y: armY, district: 1 }),
    part(build.x, build.z, 0.5, 0.42, 0.5, { y: armY - 0.32, district: 1 }),
  ]);
  add([
    part(build.x, build.z, 0.16, 0.9, 0.16, {
      y: armY - 1.1,
      district: 1,
      pump: true,
    }),
  ]);
  add([
    part(build.x - 1.5, build.z - 1.5, 0.7, 3.4, 0.7, {
      y: DECK,
      district: 1,
    }),
    part(build.x - 1.5, build.z - 1.5, 0.86, 0.2, 0.86, {
      y: DECK + 3.4,
      kind: "signal",
      district: 1,
    }),
  ]);

  // Ship: packed crates on the platform and a dispatch gate over the
  // outgoing belt.
  add(
    [
      [-1.35, 1.35],
      [-0.75, 1.35],
      [-1.35, 0.75],
    ].map(([dx = 0, dz = 0]) =>
      part(ship.x + dx, ship.z + dz, 0.5, 0.5, 0.5, { y: DECK, district: 2 })
    )
  );
  add([
    part(ship.x - 1.35, ship.z + 1.35, 0.5, 0.5, 0.5, {
      y: DECK + 0.5,
      district: 2,
    }),
  ]);
  const gateX = ship.x + PAD + 1.2;
  add([
    part(gateX, ship.z - 1.05, 0.3, 2.3, 0.3, { district: 2 }),
    part(gateX, ship.z + 1.05, 0.3, 2.3, 0.3, { district: 2 }),
    part(gateX, ship.z, 0.42, 0.32, 2.4, { y: 2.3, district: 2 }),
  ]);

  // The users: little houses around Ship that light up once the release
  // beams reach them.
  const houseSpots: ReadonlyArray<[number, number]> = [
    [-4.6, 2.6],
    [-5.6, -1.8],
    [-3.2, -4.9],
    [0.8, -5.7],
    [4.8, -4.2],
    [3.4, 3.6],
    [6.6, 2.7],
  ];
  const houses: Vec3[] = [];
  for (const [dx, dz] of houseSpots) {
    const x = ship.x + dx;
    const z = ship.z + dz;
    houses.push([x, 1.08, z]);
    add([
      part(x, z, 1, 0.72, 0.9, { district: 2, lit: true }),
      part(x, z, 0.56, 0.36, 0.9, { y: 0.72, district: 2, lit: true }),
    ]);
  }

  // Measure: a scanner arch over the incoming belt, and a chart of the
  // numbers behind the station that grows while it is active.
  const scanX = measure.x - PAD - 1.2;
  add([
    part(scanX, measure.z - 1.05, 0.3, 2, 0.3, { district: 3 }),
    part(scanX, measure.z + 1.05, 0.3, 2, 0.3, { district: 3 }),
    part(scanX, measure.z, 0.42, 0.3, 2.4, { y: 2, district: 3 }),
    part(scanX, measure.z, 0.2, 0.08, 1.8, {
      y: 1.92,
      kind: "signal",
      district: 3,
    }),
  ]);
  const chartZ = measure.z - PAD - 1.6;
  add([part(measure.x - 0.12, chartZ, 5.4, 0.1, 1.6, { district: 3 })]);
  const bars = [0.9, 1.3, 1.1, 1.7, 2.4];
  bars.forEach((h, i) => {
    add([
      part(measure.x - 2.2 + i * 1.04, chartZ, 0.72, h, 0.72, {
        y: 0.1,
        kind: i === bars.length - 1 ? "signal" : "clay",
        district: 3,
        grow: 1,
      }),
    ]);
  });

  // The lighthouse at the end of the line: Measure keeps watch on what
  // shipped. A striped tower on its own rock, a lantern whose light sweeps
  // round (the beams below), and a stepped roof.
  const lighthouse = { x: measure.x - 3, z: measure.z + PAD + 1.2 };
  {
    const beacon = { district: 3, beacon: true } as const;
    const at = (w: number, h: number, y: number, kind: BoxKind = "clay") =>
      part(lighthouse.x, lighthouse.z, w, h, w, { ...beacon, y, kind });
    const parts: Part[] = [at(1.9, 0.3, 0)];
    let y = 0.3;
    [1.04, 0.92, 0.82, 0.72, 0.64].forEach((w, i) => {
      parts.push(at(w, 0.95, y, i % 2 === 1 ? "signal" : "clay"));
      y += 0.95;
    });
    parts.push(
      at(1.0, 0.1, y),
      at(0.5, 0.6, y + 0.1, "lamp"),
      at(0.72, 0.16, y + 0.7),
      at(0.42, 0.2, y + 0.86),
      at(0.14, 0.24, y + 1.06, "signal")
    );
    add(parts);
  }

  // Belts between the stations, on legs, with products riding them: plans
  // out of Plan, blocks out of Build and Ship.
  const products: Array<[number, number, number]> = [
    [0.8, 0.12, 0.8],
    [0.62, 0.62, 0.62],
    [0.62, 0.62, 0.62],
  ];
  for (let k = 0; k < spots.length - 1; k++) {
    const a = spots[k]!;
    const b = spots[k + 1]!;
    const dx = Math.sign(b.x - a.x);
    const dz = Math.sign(b.z - a.z);
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const run = length - PAD * 2;
    const mid: [number, number] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    const along = (t: number): [number, number] => [
      mid[0] + dx * t,
      mid[1] + dz * t,
    ];
    const size = (l: number, w: number): [number, number] =>
      dx !== 0 ? [l, w] : [w, l];
    const [bw, bd] = size(run + 0.2, BELT_WIDTH);
    const parts: Part[] = [
      part(mid[0], mid[1], bw, BELT_THICK, bd, {
        y: DECK - BELT_DROP - BELT_THICK,
        kind: "belt",
        belt: [dx, dz],
      }),
    ];
    for (let t = -run / 2 + 0.6; t < run / 2; t += 2.2) {
      const [lx, lz] = along(t);
      const off = BELT_WIDTH / 2 - 0.12;
      parts.push(
        part(
          lx + dz * off,
          lz + dx * off,
          0.14,
          DECK - BELT_DROP - BELT_THICK,
          0.14
        ),
        part(
          lx - dz * off,
          lz - dx * off,
          0.14,
          DECK - BELT_DROP - BELT_THICK,
          0.14
        )
      );
    }
    add(parts);

    // Products leave just past the Plan table, or from under the Build and
    // Ship machines, and shrink into the next station.
    const inset = k === 0 ? PAD : 1;
    const ax = a.x + dx * inset;
    const az = a.z + dz * inset;
    const bx = b.x - dx * 1;
    const bz = b.z - dz * 1;
    const span = Math.hypot(bx - ax, bz - az);
    const count = Math.floor(span / 2.4);
    const [pw, ph, pd] = products[k] ?? [0.6, 0.6, 0.6];
    for (let i = 0; i < count; i++) {
      const phase = i / count;
      add(
        [
          part(ax + (bx - ax) * phase, az + (bz - az) * phase, pw, ph, pd, {
            y: DECK - BELT_DROP,
            flow: { ax, az, bx, bz, phase, rate: BELT_SPEED / span },
          }),
        ],
        delayFor(mid[0], mid[1])
      );
    }
  }

  // The project block, posed at Plan. The scene moves it along the line.
  const start = rests[0]!;
  add([
    part(start.x, start.z, start.w, start.h, start.d, {
      y: start.y,
      kind: "accent",
      moves: true,
    }),
  ]);

  // A few pallets of crates on the factory floor, clear of the line.
  const onLine = (x: number, z: number) =>
    spots.some((c) => Math.hypot(x - c.x, z - c.z) < FIELD_RADIUS + 1) ||
    houses.some(([hx, , hz]) => Math.hypot(x - hx, z - hz) < 1.8) ||
    // the belts
    (Math.abs(z - LEG / 2) < 2 && x > -LEG && x < 0) ||
    (Math.abs(x) < 2 && Math.abs(z) < LEG / 2) ||
    (Math.abs(z + LEG / 2) < 2 && x > 0 && x < LEG);
  let placed = 0;
  for (let tries = 0; tries < 400 && placed < 14; tries++) {
    const x = (random() - 0.5) * 44;
    const z = (random() - 0.5) * 30;
    if (onLine(x, z)) continue;
    const parts: Part[] = [part(x + 0.24, z + 0.24, 1.2, 0.12, 1.2)];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        if (random() < 0.25) continue;
        parts.push(
          part(x + i * 0.48, z + j * 0.48, 0.42, 0.36 + random() * 0.1, 0.42, {
            y: 0.12,
          })
        );
      }
    }
    add(parts);
    placed++;
  }

  // Dot fields: a grid of discs around each station.
  const dots: Dot[] = [];
  const step = 0.62;
  spots.forEach((c, district) => {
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

  // Beams: the arc from Measure back to Plan, cut into segments, then one
  // release beam from Ship to each user's house.
  const beams: Beam[] = [];
  for (let k = 0; k < ARC_SEGMENTS; k++) {
    const from = k / ARC_SEGMENTS;
    const to = (k + 1) / ARC_SEGMENTS;
    beams.push({
      a: returnPoint(rests, from),
      b: returnPoint(rests, to),
      track: RETURN_TRACK,
      from,
      to,
    });
  }
  // Two lights, opposite each other, sweeping round the lantern and
  // dipping toward the floor as they reach out.
  const lamp = boxes.findIndex((box) => box.kind === "lamp");
  const lampBox = boxes[lamp];
  if (lampBox) {
    const a: Vec3 = [lampBox.x, lampBox.y + lampBox.h / 2, lampBox.z];
    for (const heading of [0, Math.PI]) {
      beams.push({
        a,
        b: [a[0] + LIGHT_REACH, a[1] - LIGHT_REACH * 0.14, a[2]],
        track: LIGHT_TRACK,
        from: 0,
        to: 1,
        lamp,
        heading,
      });
    }
  }
  const dispatch = rests[2]!;
  for (const house of houses) {
    beams.push({
      a: [dispatch.x, dispatch.y + dispatch.h, dispatch.z],
      b: house,
      track: RELEASE_TRACK,
      from: 0,
      to: 1,
    });
  }

  // Labels float just above each station's tallest part.
  const districts: District[] = spots.map((spot, i) => {
    let top = 1;
    for (const box of boxes) {
      // The lighthouse stands beside Measure; the label stays over the
      // station itself.
      if (box.district === i && !box.lit && !box.beacon) {
        top = Math.max(top, box.y + box.h);
      }
    }
    return { ...spot, label: [spot.x, top + 0.9, spot.z] };
  });

  return { boxes, dots, beams, districts, rests, groups: group };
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
    return { tx: 0, tz: 0, zoom: 12, yaw: YAW, pitch: PITCH };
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
  /** The arc back to Plan as one polyline (release beams are live-only). */
  arcs: string[];
  /** Where each district's label sits (its text baseline, centred). */
  labels: Array<[number, number]>;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The overview camera's picture as SVG polygons: each box's top and its
 * two camera-facing sides, painted back to front, plus soft footprint
 * shadows and the loop arcs. Coordinates are rounded so server and client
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
  /**
   * The outline, or null when nothing of it would show: wholly outside the
   * picture (`margin` covers a blur's spread) or edge-on, with no area.
   * Skipping those keeps the server-rendered markup lean.
   */
  const shape = (pts: Vec3[], margin = 0): string | null => {
    const screen = pts.map(toScreen);
    const xs = screen.map(([x]) => x);
    const ys = screen.map(([, y]) => y);
    if (
      Math.max(...xs) < -margin ||
      Math.min(...xs) > width + margin ||
      Math.max(...ys) < -margin ||
      Math.min(...ys) > height + margin
    ) {
      return null;
    }
    let area = 0;
    screen.forEach(([x, y], i) => {
      const [nx, ny] = screen[(i + 1) % screen.length] ?? [x, y];
      area += x * ny - nx * y;
    });
    if (Math.abs(area) < 1) return null;
    return screen.map((p) => p.join(",")).join(" ");
  };

  // Painter's order: the deck (platforms, belts and their legs) first,
  // since a long belt's centre can sit nearer than a product riding it;
  // then everything else, back to front.
  const deck = (box: Box) => box.y + box.h <= DECK + 0.01;
  const sorted = [...world.boxes].sort((a, b) => {
    if (deck(a) !== deck(b)) return deck(a) ? -1 : 1;
    const da = project(m, [a.x, a.y + a.h / 2, a.z])[2];
    const db = project(m, [b.x, b.y + b.h / 2, b.z])[2];
    return db - da;
  });

  const faces: StillFace[] = [];
  const shadows: string[] = [];
  const [lx, ly, lz] = LIGHT;
  for (const box of sorted) {
    // Products are drawn at their time-0 size along the belt.
    const k = box.flow ? flowScale(box.flow.phase) : 1;
    if (k < 0.05) continue;
    const x0 = box.x - (box.w * k) / 2;
    const x1 = box.x + (box.w * k) / 2;
    const z0 = box.z - (box.d * k) / 2;
    const z1 = box.z + (box.d * k) / 2;
    // Grown parts are drawn at their resting (half-grown) height.
    const h = (box.grow ? box.h * 0.55 : box.h) * k;
    const y0 = box.y;
    const y1 = box.y + h;
    if (y0 < 0.01) {
      const sx = (-lx / ly) * h * 0.55;
      const sz = (-lz / ly) * h * 0.55;
      // The shadow layer is blurred (stdDeviation 7): keep the ones whose
      // soft edge still reaches into the picture.
      const shadow = shape(
        [
          [x0, 0, z0],
          [x1 + Math.max(sx, 0), 0, z0 + Math.min(sz, 0)],
          [x1 + sx, 0, z1 + sz],
          [x0 + Math.min(sx, 0), 0, z1 + Math.max(sz, 0)],
        ],
        24
      );
      if (shadow) shadows.push(shadow);
    }
    const sides: Array<[FaceShade, Vec3[]]> = [
      [
        "left",
        [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
      ],
      [
        "right",
        [
          [x1, y0, z1],
          [x1, y0, z0],
          [x1, y1, z0],
          [x1, y1, z1],
        ],
      ],
      [
        "top",
        [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
      ],
    ];
    for (const [shade, corners] of sides) {
      const points = shape(corners);
      if (points) faces.push({ kind: box.kind, shade, points });
    }
  }

  const arcs: string[] = [];
  for (const beam of world.beams) {
    if (beam.track !== RETURN_TRACK) continue;
    if (beam.from === 0) arcs[beam.track] = toScreen(beam.a).join(",");
    arcs[beam.track] += ` ${toScreen(beam.b).join(",")}`;
  }

  const labels = world.districts.map((district) => toScreen(district.label));

  return {
    width,
    height,
    shadows,
    faces,
    arcs: arcs.filter(Boolean),
    labels,
  };
}
