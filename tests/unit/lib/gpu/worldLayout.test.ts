import { describe, it, expect } from "vitest";
import {
  activation,
  buildStill,
  buildWorld,
  cameraAt,
  cameraStop,
  DISTRICTS,
  groundAt,
  project,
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

  it("draws beams between districts", () => {
    expect(world.beams.length).toBeGreaterThan(0);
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

  it("draws three faces per block plus shadows and beams", () => {
    expect(still.faces.length).toBe(buildWorld().boxes.length * 3);
    expect(still.shadows.length).toBeGreaterThan(0);
    expect(still.beams.length).toBe(buildWorld().beams.length);
  });

  it("rounds coordinates to one decimal so markup hydrates cleanly", () => {
    for (const face of still.faces.slice(0, 40)) {
      for (const n of face.points.split(/[ ,]/)) {
        expect(n).toMatch(/^-?\d+(\.\d)?$/);
      }
    }
  });

  it("is identical on every call", () => {
    expect(buildStill(buildWorld(), 1600, 900)).toEqual(still);
  });
});
