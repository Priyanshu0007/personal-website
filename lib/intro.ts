/**
 * Coordinates the landing intro with the hero.
 *
 * - An inline script (INTRO_BOOT_SCRIPT, in the root layout) runs before
 *   first paint and sets
 *   `<html data-intro="play">` on the first landing visit of a session, so the
 *   loader shows without a flash and is skipped on repeat visits.
 * - The hero calls `markHeroReady()` once its first WebGPU frame is drawn, or
 *   as soon as it knows there will be none.
 * - The loader waits for that, then calls `markIntroDone()`, which tells the
 *   hero to raise its buildings.
 * - The intro never holds a visitor who wants to move: the boot script turns
 *   "play" into "out" on their first scroll, touch, key or click, and at
 *   INTRO_MAX_MS whatever happens, even before React has loaded. Scrolling is
 *   locked during "play" only.
 */

export const INTRO_SESSION_KEY = "pg-intro-seen";
/**
 * Set once the hero's WebGPU scene has drawn in this session. While
 * `<html data-world-gpu>` is on, the hero waits on its plain background for
 * the live scene instead of showing the SVG still first: the still swapping
 * for the live scene a moment later read as a jolt.
 */
export const WORLD_GPU_KEY = "pg-world-gpu";

/** Shortest time the loader stays up when nobody interrupts it. */
export const INTRO_MIN_MS = 700;
/** Longest time the loader waits for the hero before revealing anyway. */
export const INTRO_MAX_MS = 1600;
/** Length of the loader's exit (orbits erase, mark lifts). */
export const INTRO_EXIT_MS = 700;

/**
 * Runs before paint from the root layout's <head>, which never re-renders on
 * client navigation (a <script> rendered by React on the client is never
 * executed and logs an error). So it checks the path itself: the intro only
 * plays on a hard load of the landing page. Must stay tiny and
 * dependency-free.
 *
 * On the landing page it also asks for a GPU adapter and drops the answer.
 * The first request of a browser session starts the GPU up, which can take
 * longer than everything else the hero waits for; asking here lets that
 * overlap the download and hydration instead of following them.
 */
export const INTRO_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var r=matchMedia("(prefers-reduced-motion: reduce)").matches;if(!r&&sessionStorage.getItem("${WORLD_GPU_KEY}"))d.dataset.worldGpu="";if(location.pathname!=="/")return;if(r)return;if(navigator.gpu)navigator.gpu.requestAdapter().catch(function(){});if(sessionStorage.getItem("${INTRO_SESSION_KEY}"))return;sessionStorage.setItem("${INTRO_SESSION_KEY}","1");d.dataset.intro="play";var o=function(){if(d.dataset.intro==="play")d.dataset.intro="out"};["wheel","touchstart","keydown","pointerdown"].forEach(function(e){addEventListener(e,o,{once:true,passive:true})});setTimeout(o,${INTRO_MAX_MS});}catch(e){}})();`;

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

let heroReady = deferred();
let introDone = deferred();

export function markHeroReady(): void {
  heroReady.resolve();
}

export function whenHeroReady(): Promise<void> {
  return heroReady.promise;
}

export function markIntroDone(): void {
  introDone.resolve();
}

export function whenIntroDone(): Promise<void> {
  return introDone.promise;
}

/**
 * True while the loader owns the screen (set by INTRO_BOOT_SCRIPT). False
 * once it starts to leave.
 */
export function isIntroPlaying(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.intro === "play"
  );
}

/** Resolves when the loader starts to leave, whoever asked it to. */
export function whenIntroLeaves(): Promise<void> {
  return new Promise((resolve) => {
    if (!isIntroPlaying()) return resolve();
    const observer = new MutationObserver(() => {
      if (isIntroPlaying()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-intro"],
    });
  });
}

/**
 * Records whether the hero's live scene works here, for the rest of the
 * session (see WORLD_GPU_KEY). Pass false when it can't run, so the SVG
 * still comes back.
 */
export function markWorldGpu(works: boolean): void {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  try {
    if (works) sessionStorage.setItem(WORLD_GPU_KEY, "1");
    else sessionStorage.removeItem(WORLD_GPU_KEY);
  } catch {
    // Storage blocked: the flag just lasts for this page.
  }
  if (works) html.dataset.worldGpu = "";
  else delete html.dataset.worldGpu;
}

/** Test helper: start a fresh intro cycle. */
export function resetIntroSignals(): void {
  heroReady = deferred();
  introDone = deferred();
}
