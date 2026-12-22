import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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
function boot({
  reduced = false,
  seen = false,
  gpu = false,
  path = "/",
  navigator = {} as { gpu?: { requestAdapter: () => Promise<unknown> } },
} = {}) {
  const store = new Map<string, string>(seen ? [[INTRO_SESSION_KEY, "1"]] : []);
  if (gpu) store.set(WORLD_GPU_KEY, "1");
  const html = { dataset: {} as Record<string, string> };
  const page = new EventTarget();
  const run = new Function(
    "document",
    "sessionStorage",
    "matchMedia",
    "location",
    "navigator",
    "addEventListener",
    INTRO_BOOT_SCRIPT
  );
  run(
    { documentElement: html },
    {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
    () => ({ matches: reduced }),
    { pathname: path },
    navigator,
    page.addEventListener.bind(page)
  );
  return { html, store, page };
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
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it.each(["wheel", "touchstart", "keydown", "pointerdown"])(
      "lets the visitor in on their first %s, before React loads",
      (type) => {
        const { html, page } = boot();
        page.dispatchEvent(new Event(type));
        expect(html.dataset.intro).toBe("out");

        // The loader has finished leaving: later input changes nothing.
        delete html.dataset.intro;
        page.dispatchEvent(new Event("wheel"));
        vi.advanceTimersByTime(INTRO_MAX_MS);
        expect(html.dataset.intro).toBeUndefined();
      }
    );

    it("ends at the cap even if the page's own code never runs", () => {
      const { html } = boot();
      vi.advanceTimersByTime(INTRO_MAX_MS - 1);
      expect(html.dataset.intro).toBe("play");
      vi.advanceTimersByTime(1);
      expect(html.dataset.intro).toBe("out");
    });

    it("wakes the GPU on the landing page only, and not for a still", () => {
      const requestAdapter = vi.fn(async () => Promise.reject(new Error("no")));
      const navigator = { gpu: { requestAdapter } };
      boot({ navigator, path: "/uses" });
      boot({ navigator, reduced: true });
      expect(requestAdapter).not.toHaveBeenCalled();
      boot({ navigator });
      boot({ navigator, seen: true });
      expect(requestAdapter).toHaveBeenCalledTimes(2);
    });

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
    expect(INTRO_MAX_MS).toBeLessThanOrEqual(1600);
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
