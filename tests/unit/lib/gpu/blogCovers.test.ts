import { describe, it, expect } from "vitest";
import {
  COVER_TONES,
  coverAngle,
  coverSeed,
  coverTones,
  hueOf,
  MIN_HUE_GAP,
  hashString,
  plateIndex,
} from "@/lib/gpu/blogCovers";

describe("plateIndex", () => {
  it.each([
    [0, "01"],
    [8, "09"],
    [9, "10"],
    [41, "42"],
  ])("numbers position %i as %s", (position, label) => {
    expect(plateIndex(position)).toBe(label);
  });
});

describe("cover seeds", () => {
  it("hashes the same id the same way, and different ids differently", () => {
    expect(hashString("new-twitter-like")).toBe(hashString("new-twitter-like"));
    expect(hashString("a")).not.toBe(hashString("b"));
  });

  it("gives each article a stable seed in 0..1", () => {
    const ids = ["sass-colors", "new-twitter-like", "a", "b", ""];
    for (const id of ids) {
      expect(coverSeed(id)).toBe(coverSeed(id));
      expect(coverSeed(id)).toBeGreaterThanOrEqual(0);
      expect(coverSeed(id)).toBeLessThan(1);
    }
    expect(coverSeed("sass-colors")).not.toBe(coverSeed("new-twitter-like"));
  });

  it("angles the fallback gradient by the seed, in whole degrees", () => {
    const angle = coverAngle("sass-colors");
    expect(Number.isInteger(angle)).toBe(true);
    expect(angle).toBeGreaterThanOrEqual(0);
    expect(angle).toBeLessThanOrEqual(360);
  });
});

describe("hueOf", () => {
  it.each([
    ["#ff0000", 0],
    ["#00ff00", 120],
    ["#0000ff", 240],
    ["#ff00ff", 300],
    ["#808080", 0],
  ])("reads the hue of %s as %i", (hex, hue) => {
    expect(hueOf(hex)).toBeCloseTo(hue);
  });
});

describe("coverTones", () => {
  const ids = Array.from({ length: 40 }, (_, i) => `article-${i}`);
  const setOf = (tone: readonly string[]) =>
    COVER_TONES.findIndex((t) => t[2] === tone[2]);

  it("keeps every tone plain hex, so the scene can parse it", () => {
    for (const tone of COVER_TONES) {
      for (const hex of tone) expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("gives an article the same colours on every visit", () => {
    expect(coverTones(ids)).toEqual(coverTones(ids));
    // Its own colours don't depend on what comes after it.
    expect(coverTones(ids.slice(0, 5))).toEqual(coverTones(ids).slice(0, 5));
  });

  it("draws every colour from a set, main colours in either order", () => {
    for (const tone of coverTones(ids)) {
      const set = COVER_TONES[setOf(tone)]!;
      expect([
        [set[0], set[1], set[2]],
        [set[1], set[0], set[2]],
      ]).toContainEqual([...tone]);
    }
  });

  it("spreads articles over the sets and both orders", () => {
    const tones = coverTones(ids);
    expect(new Set(tones.map(setOf)).size).toBe(COVER_TONES.length);
    expect(new Set(tones.map((t) => t[0])).size).toBeGreaterThan(
      COVER_TONES.length
    );
  });

  it("never repeats a set beside or above a card, in one or two columns", () => {
    const sets = coverTones(ids).map(setOf);
    sets.forEach((set, i) => {
      if (i >= 1) expect(set).not.toBe(sets[i - 1]);
      if (i >= 2) expect(set).not.toBe(sets[i - 2]);
    });
  });

  it("keeps neighbours' lead colours apart in hue, in one or two columns", () => {
    const gap = (a: number, b: number) => {
      const d = Math.abs(a - b);
      return Math.min(d, 360 - d);
    };
    const hues = coverTones(ids).map((t) => hueOf(t[0]));
    hues.forEach((hue, i) => {
      if (i >= 1)
        expect(gap(hue, hues[i - 1]!)).toBeGreaterThanOrEqual(MIN_HUE_GAP);
      if (i >= 2)
        expect(gap(hue, hues[i - 2]!)).toBeGreaterThanOrEqual(MIN_HUE_GAP);
    });
  });
});
