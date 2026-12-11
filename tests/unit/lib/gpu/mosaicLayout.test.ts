import { describe, it, expect } from "vitest";
import {
  NARROW,
  SHAPES,
  TONES,
  WIDE,
  randomTile,
  shapePath,
} from "@/lib/gpu/mosaicLayout";
import { particlesPerTile } from "@/lib/gpu/mosaicField";

describe("lib/gpu/mosaicLayout", () => {
  it.each([
    ["WIDE", WIDE],
    ["NARROW", NARROW],
  ])("%s fills its grid exactly", (_name, layout) => {
    expect(layout.tiles).toHaveLength(layout.cols * layout.rows);
  });

  it.each([
    ["WIDE", WIDE],
    ["NARROW", NARROW],
  ])("%s puts the PG mark on a coral circle", (_name, layout) => {
    expect(layout.tiles[layout.logo]).toEqual({
      shape: "circle",
      tone: "coral",
      rot: 0,
    });
  });

  it("has an SVG path for every shape except empty", () => {
    for (const shape of SHAPES) {
      if (shape === "empty") expect(shapePath(shape)).toBeNull();
      else expect(shapePath(shape)).toMatch(/^M.*Z$/);
    }
  });

  it("draws random tiles from the known shapes, tones and turns", () => {
    let seed = 0;
    const random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 200; i++) {
      const tile = randomTile(random);
      expect(SHAPES).toContain(tile.shape);
      expect(TONES).toContain(tile.tone);
      expect([0, 1, 2, 3]).toContain(tile.rot);
    }
  });

  it("comes up empty only when the first roll is low", () => {
    expect(randomTile(() => 0.1).shape).toBe("empty");
    expect(randomTile(() => 0.5).shape).not.toBe("empty");
  });
});

describe("particlesPerTile", () => {
  it("scales with tile area, within a floor and a ceiling", () => {
    expect(particlesPerTile(10)).toBe(260);
    expect(particlesPerTile(80)).toBe(Math.round((80 * 80) / 5.5));
    expect(particlesPerTile(400)).toBe(2200);
  });

  it("halves the count in lite mode", () => {
    expect(particlesPerTile(400, true)).toBe(1100);
  });
});
