import { describe, it, expect } from "vitest";
import {
  activation,
  buildStill,
  buildWorld,
  cameraAt,
  cameraStop,
  DECK,
  DISTRICTS,
  flowScale,
  groundAt,
  hoverable,
  LIGHT_TRACK,
  project,
  projectAt,
  RELEASE_TRACK,
  RETURN_TRACK,
  returnPoint,
  returnReach,
  seeded,
  STOPS,
  viewProjection,
} from "@/lib/gpu/worldLayout";

describe("seeded", () => {
  it("repeats the same sequence for the same seed", () => {
    const a = seeded(3);
    const b = seeded(3);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    for (const n of first) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });
});

describe("buildWorld", () => {
  const world = buildWorld();

  it("is deterministic, so server and client draw the same city", () => {
    expect(buildWorld()).toEqual(world);
  });

  it("has one district per loop stage, with blocks and dots in each", () => {
    expect(world.districts.map((d) => d.id)).toEqual([...DISTRICTS]);
    DISTRICTS.forEach((_, i) => {
      expect(world.boxes.some((b) => b.district === i)).toBe(true);
      expect(world.dots.some((d) => d.district === i)).toBe(true);
    });
  });

  it("keeps every block a real, upright box on or above the ground", () => {
    for (const box of world.boxes) {
      expect(box.w).toBeGreaterThan(0);
      expect(box.h).toBeGreaterThan(0);
      expect(box.d).toBeGreaterThan(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.group).toBeLessThan(world.groups);
    }
  });

  it("marks the Measure bars as growing, ending on a signal bar", () => {
    const measure = DISTRICTS.indexOf("measure");
    const bars = world.boxes.filter(
      (b) => b.district === measure && b.grow === 1
    );
    expect(bars.length).toBeGreaterThanOrEqual(4);
    expect(bars.at(-1)?.kind).toBe("signal");
  });

  it("joins the stations with belts carrying products", () => {
    const belts = world.boxes.filter((b) => b.kind === "belt");
    expect(belts).toHaveLength(DISTRICTS.length - 1);
    // A belt runs just under the platforms it joins: level with them, the
    // overlapping tops fought over the same pixels and the seam flickered.
    const beltTop = belts[0]!.y + belts[0]!.h;
    for (const belt of belts) {
      expect(belt.y + belt.h).toBeCloseTo(beltTop);
      expect(belt.y + belt.h).toBeLessThan(DECK - 0.02);
      expect(belt.y + belt.h).toBeGreaterThan(DECK - 0.1);
      expect(belt.belt).toBeDefined();
    }
    const products = world.boxes.filter((b) => b.flow);
    expect(products.length).toBeGreaterThan(6);
    for (const { flow, y } of products) {
      // Standing on the belt, not floating over it.
      expect(y).toBeCloseTo(beltTop);
      expect(flow!.phase).toBeGreaterThanOrEqual(0);
      expect(flow!.phase).toBeLessThan(1);
      expect(flow!.rate).toBeGreaterThan(0);
    }
  });

  it("has exactly one project block, starting as a plan at Plan", () => {
    const moving = world.boxes.filter((b) => b.moves);
    expect(moving).toHaveLength(1);
    expect(moving[0]).toMatchObject({
      kind: "accent",
      x: world.districts[0]?.x,
      z: world.districts[0]?.z,
    });
    expect(moving[0]!.h).toBeLessThan(0.3);
  });

  it("beams from Ship to every user's house, and arcs back to Plan", () => {
    const houses = world.boxes.filter((b) => b.lit && b.y === 0);
    const release = world.beams.filter((b) => b.track === RELEASE_TRACK);
    expect(houses.length).toBeGreaterThanOrEqual(5);
    expect(release).toHaveLength(houses.length);
    const back = world.beams.filter((b) => b.track === RETURN_TRACK);
    expect(back[0]?.from).toBe(0);
    expect(back.at(-1)?.to).toBe(1);
  });

  it("keeps watch from a lighthouse beside Measure, its lights sweeping from the lantern", () => {
    const measure = world.districts[3]!;
    const tower = world.boxes.filter((b) => b.beacon);
    expect(tower.length).toBeGreaterThanOrEqual(6);
    // One machine: it lifts as one under the pointer.
    expect(new Set(tower.map((b) => b.group)).size).toBe(1);
    for (const part of tower) {
      expect(part.district).toBe(3);
      // On its own rock, off the platform the project block stops on.
      expect(
        Math.max(Math.abs(part.x - measure.x), Math.abs(part.z - measure.z))
      ).toBeGreaterThan(2.2);
    }
    // The tallest thing at Measure: the landmark at the end of the line.
    const top = Math.max(...tower.map((b) => b.y + b.h));
    for (const box of world.boxes) {
      if (box.district === 3 && !box.beacon) {
        expect(box.y + box.h).toBeLessThan(top);
      }
    }
    // Striped, with a lantern near the top.
    expect(tower.some((b) => b.kind === "signal")).toBe(true);
    const lamps = world.boxes.filter((b) => b.kind === "lamp");
    expect(lamps).toHaveLength(1);
    expect(lamps[0]!.beacon).toBe(true);

    const lights = world.beams.filter((b) => b.track === LIGHT_TRACK);
    expect(lights).toHaveLength(2);
    const lampIndex = world.boxes.indexOf(lamps[0]!);
    for (const light of lights) {
      expect(light.lamp).toBe(lampIndex);
      expect(light.a[1]).toBeGreaterThan(lamps[0]!.y);
      expect(light.a[1]).toBeLessThan(lamps[0]!.y + lamps[0]!.h);
      // It reaches out over the station, not down through it.
      expect(light.b[1]).toBeGreaterThan(3);
    }
    expect(lights.map((l) => l.heading)).toEqual([0, Math.PI]);
  });

  it("puts each label above its station", () => {
    for (const district of world.districts) {
      expect(district.label[0]).toBe(district.x);
      expect(district.label[2]).toBe(district.z);
      expect(district.label[1]).toBeGreaterThan(DECK + 1);
    }
    // Measure's label stays over the station, not up on the lighthouse.
    const lighthouseTop = Math.max(
      ...world.boxes.filter((b) => b.beacon).map((b) => b.y + b.h)
    );
    expect(world.districts[3]!.label[1]).toBeLessThan(lighthouseTop);
  });
});

describe("the project block", () => {
  const world = buildWorld();

  it("rests at each station when the camera does", () => {
    world.rests.forEach((rest, i) => {
      const pose = projectAt(world, i + 1);
      expect(pose.x).toBeCloseTo(rest.x);
      expect(pose.z).toBeCloseTo(rest.z);
      expect(pose.y).toBeCloseTo(DECK);
    });
    expect(projectAt(world, 0)).toEqual(projectAt(world, 1));
    expect(projectAt(world, 99)).toEqual(projectAt(world, STOPS - 1));
  });

  it("is a flat plan until it reaches the arm, then a block", () => {
    expect(projectAt(world, 1).h).toBeLessThan(0.3);
    expect(projectAt(world, 1.5).h).toBeLessThan(0.3);
    expect(projectAt(world, 2).h).toBeCloseTo(world.rests[1]!.h);
    expect(projectAt(world, 3.5).h).toBeCloseTo(world.rests[1]!.h);
  });

  it("rides the belt between stations, along one axis at a time", () => {
    const [plan, build] = world.rests;
    const mid = projectAt(world, 1.5);
    const belt = world.boxes.find((b) => b.kind === "belt")!;
    expect(mid.y).toBeCloseTo(belt.y + belt.h);
    expect(mid.z).toBeCloseTo(plan!.z);
    expect(mid.x).toBeGreaterThan(plan!.x);
    expect(mid.x).toBeLessThan(build!.x);
  });
});

describe("returnPoint / returnReach", () => {
  const { rests } = buildWorld();

  it("arcs from Measure up and over, back to Plan", () => {
    const start = returnPoint(rests, 0);
    const end = returnPoint(rests, 1);
    expect(start[0]).toBeCloseTo(rests[3]!.x);
    expect(end[0]).toBeCloseTo(rests[0]!.x);
    expect(returnPoint(rests, 0.5)[1]).toBeGreaterThan(start[1] + 2);
  });

  it("draws only as the block reaches Measure", () => {
    expect(returnReach(0)).toBe(0);
    expect(returnReach(3)).toBe(0);
    expect(returnReach(3.7)).toBeGreaterThan(0);
    expect(returnReach(STOPS - 1)).toBeCloseTo(1);
  });
});

describe("flowScale", () => {
  it("grows a product in leaving a station and shrinks it into the next", () => {
    expect(flowScale(0)).toBe(0);
    expect(flowScale(0.5)).toBe(1);
    expect(flowScale(1)).toBe(0);
    expect(flowScale(0.06)).toBeGreaterThan(0);
    expect(flowScale(0.06)).toBeLessThan(1);
  });
});

describe("hoverable", () => {
  const world = buildWorld();

  it("never lifts the deck, so stations don't jump under the cursor", () => {
    const deck = world.boxes.filter((b) => b.y + b.h <= DECK + 0.01);
    expect(deck.length).toBeGreaterThan(0);
    for (const box of deck) expect(hoverable(box)).toBe(false);
  });

  it("leaves moving things alone and lets machines and houses lift", () => {
    for (const box of world.boxes) {
      if (box.flow || box.moves || box.pump) expect(hoverable(box)).toBe(false);
    }
    expect(world.boxes.some((b) => b.lit && hoverable(b))).toBe(true);
  });
});

describe("camera", () => {
  const world = buildWorld();

  it("frames the whole city at stop 0 and zooms into each district", () => {
    const overview = cameraStop(world, 0, 16 / 9);
    expect(overview).toMatchObject({ tx: 0, tz: 0 });
    for (let stop = 1; stop < STOPS; stop++) {
      expect(cameraStop(world, stop, 16 / 9).zoom).toBeLessThan(overview.zoom);
    }
  });

  it("puts the district in view, right of centre on wide screens", () => {
    const aspect = 16 / 9;
    world.districts.forEach((district, i) => {
      const m = viewProjection(cameraStop(world, i + 1, aspect), aspect);
      const [x, y] = project(m, [district.x, 0, district.z]);
      expect(x).toBeGreaterThan(0);
      expect(Math.abs(x)).toBeLessThan(1);
      expect(Math.abs(y)).toBeLessThan(1);
    });
  });

  it("puts the district above centre on tall screens", () => {
    const aspect = 9 / 19;
    world.districts.forEach((district, i) => {
      const m = viewProjection(cameraStop(world, i + 1, aspect), aspect);
      const [x, y] = project(m, [district.x, 0, district.z]);
      expect(y).toBeGreaterThan(0);
      expect(Math.abs(x)).toBeLessThan(1);
    });
  });

  it("lands exactly on each stop and clamps outside the range", () => {
    const aspect = 1.5;
    for (let stop = 0; stop < STOPS; stop++) {
      expect(cameraAt(world, stop, aspect)).toEqual(
        cameraStop(world, stop, aspect)
      );
    }
    expect(cameraAt(world, -2, aspect)).toEqual(cameraStop(world, 0, aspect));
    expect(cameraAt(world, 99, aspect)).toEqual(
      cameraStop(world, STOPS - 1, aspect)
    );
  });

  it("finds the ground point under the centre of the screen", () => {
    const aspect = 1.5;
    const camera = cameraStop(world, 2, aspect);
    const hit = groundAt(camera, aspect, 0, 0);
    expect(hit?.[0]).toBeCloseTo(camera.tx, 4);
    expect(hit?.[1]).toBeCloseTo(camera.tz, 4);
  });
});

describe("activation", () => {
  it("lights one district at a time at the stops", () => {
    expect(activation(0)).toEqual([0, 0, 0, 0]);
    expect(activation(1)).toEqual([1, 0, 0, 0]);
    expect(activation(4)).toEqual([0, 0, 0, 1]);
  });

  it("cross-fades between neighbours", () => {
    const [a = 0, b = 0, c = 0] = activation(1.5);
    expect(a).toBeCloseTo(0.5);
    expect(b).toBeCloseTo(0.5);
    expect(c).toBe(0);
  });
});

describe("buildStill", () => {
  const still = buildStill(buildWorld(), 1600, 900);

  it("draws up to three faces per visible block, shadows, the way back and labels", () => {
    const visible = buildWorld().boxes.filter(
      (b) => !b.flow || flowScale(b.flow.phase) >= 0.05
    );
    expect(still.faces.length).toBeGreaterThan(visible.length);
    expect(still.faces.length).toBeLessThanOrEqual(visible.length * 3);
    expect(still.shadows.length).toBeGreaterThan(0);
    // Only the way back: the release beams and lighthouse lights are live-only.
    expect(still.arcs).toHaveLength(1);
    expect(still.labels).toHaveLength(DISTRICTS.length);
  });

  it("rounds coordinates to one decimal so markup hydrates cleanly", () => {
    for (const face of still.faces.slice(0, 40)) {
      for (const n of face.points.split(/[ ,]/)) {
        expect(n).toMatch(/^-?\d+(\.\d)?$/);
      }
    }
  });

  it("leaves out faces that could never show", () => {
    for (const face of still.faces) {
      const pts = face.points.split(" ").map((p) => p.split(",").map(Number));
      const xs = pts.map(([x]) => x ?? 0);
      const ys = pts.map(([, y]) => y ?? 0);
      // Some part of it is inside the picture…
      expect(Math.max(...xs)).toBeGreaterThanOrEqual(0);
      expect(Math.min(...xs)).toBeLessThanOrEqual(still.width);
      expect(Math.max(...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.min(...ys)).toBeLessThanOrEqual(still.height);
      // …and it isn't edge-on.
      const span = (v: number[]) => Math.max(...v) - Math.min(...v);
      expect(span(xs) * span(ys)).toBeGreaterThan(0);
    }
  });

  it("is identical on every call", () => {
    expect(buildStill(buildWorld(), 1600, 900)).toEqual(still);
  });
});
