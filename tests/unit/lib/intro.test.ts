import { describe, it, expect, beforeEach } from "vitest";
import {
  INTRO_BOOT_SCRIPT,
  INTRO_MAX_MS,
  INTRO_MIN_MS,
  INTRO_SESSION_KEY,
  isIntroPlaying,
  markHeroReady,
  markWorldGpu,
  markIntroDone,
  resetIntroSignals,
  whenHeroReady,
  whenIntroDone,
  WORLD_GPU_KEY,
} from "@/lib/intro";

/** Runs the inline boot script against fake browser globals. */
function boot({ reduced = false, seen = false, gpu = false, path = "/" } = {}) {
  const store = new Map<string, string>(seen ? [[INTRO_SESSION_KEY, "1"]] : []);
  if (gpu) store.set(WORLD_GPU_KEY, "1");
  const html = { dataset: {} as Record<string, string> };
  const run = new Function(
    "document",
    "sessionStorage",
    "matchMedia",
    "location",
    INTRO_BOOT_SCRIPT
  );
  run(
    { documentElement: html },
    {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
    () => ({ matches: reduced }),
    { pathname: path }
  );
  return { html, store };
}

const settled = async (promise: Promise<void>) => {
  let done = false;
  void promise.then(() => (done = true));
  await Promise.resolve();
  await Promise.resolve();
  return done;
};

describe("lib/intro", () => {
  beforeEach(() => resetIntroSignals());

  describe("INTRO_BOOT_SCRIPT", () => {
    it("plays on the first visit of a session and remembers it", () => {
      const { html, store } = boot();
      expect(html.dataset.intro).toBe("play");
      expect(store.get(INTRO_SESSION_KEY)).toBe("1");
    });

    it("only plays on the landing page", () => {
      const { html, store } = boot({ path: "/projects" });
      expect(html.dataset.intro).toBeUndefined();
      expect(store.has(INTRO_SESSION_KEY)).toBe(false);
    });

    it("skips a visit the session has already seen", () => {
      expect(boot({ seen: true }).html.dataset.intro).toBeUndefined();
    });

    it("flags a session whose live hero already worked, on any page", () => {
      expect(boot({ gpu: true, path: "/projects" }).html.dataset.worldGpu).toBe(
        ""
      );
      expect(boot().html.dataset.worldGpu).toBeUndefined();
      expect(
        boot({ gpu: true, reduced: true }).html.dataset.worldGpu
      ).toBeUndefined();
    });

    it("skips under prefers-reduced-motion without marking the session", () => {
      const { html, store } = boot({ reduced: true });
      expect(html.dataset.intro).toBeUndefined();
      expect(store.has(INTRO_SESSION_KEY)).toBe(false);
    });
  });

  it("keeps the loader between its floor and its cap", () => {
    expect(INTRO_MIN_MS).toBeGreaterThanOrEqual(600);
    expect(INTRO_MAX_MS).toBeLessThanOrEqual(2500);
    expect(INTRO_MIN_MS).toBeLessThan(INTRO_MAX_MS);
  });

  it("resolves the hero and intro signals independently", async () => {
    expect(await settled(whenHeroReady())).toBe(false);
    markHeroReady();
    expect(await settled(whenHeroReady())).toBe(true);
    expect(await settled(whenIntroDone())).toBe(false);
    markIntroDone();
    expect(await settled(whenIntroDone())).toBe(true);
  });

  it("starts a fresh cycle after reset", async () => {
    markHeroReady();
    markIntroDone();
    resetIntroSignals();
    expect(await settled(whenHeroReady())).toBe(false);
    expect(await settled(whenIntroDone())).toBe(false);
  });

  it("leaves the page alone outside a browser", () => {
    expect(() => markWorldGpu(true)).not.toThrow();
  });

  it("is not playing outside a browser", () => {
    expect(isIntroPlaying()).toBe(false);
  });
});
