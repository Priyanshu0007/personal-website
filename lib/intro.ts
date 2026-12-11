/**
 * Coordinates the landing intro with the hero.
 *
 * - An inline script (INTRO_BOOT_SCRIPT, in the root layout) runs before
 *   first paint and sets
 *   `<html data-intro="play">` on the first landing visit of a session, so the
 *   loader shows without a flash and is skipped on repeat visits.
 * - The hero calls `markHeroReady()` once its first WebGPU frame is drawn, or
 *   as soon as it knows there will be none.
 * - The loader waits for that (or a hard cap), then calls `markIntroDone()`,
 *   which tells the hero to spread its particles.
 */

export const INTRO_SESSION_KEY = "pg-intro-seen";

/**
 * Runs before paint from the root layout's <head>, which never re-renders on
 * client navigation (a <script> rendered by React on the client is never
 * executed and logs an error). So it checks the path itself: the intro only
 * plays on a hard load of the landing page. Must stay tiny and
 * dependency-free.
 */
export const INTRO_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;if(location.pathname!=="/")return;if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;if(sessionStorage.getItem("${INTRO_SESSION_KEY}"))return;sessionStorage.setItem("${INTRO_SESSION_KEY}","1");d.dataset.intro="play";}catch(e){}})();`;

/** Shortest time the loader stays up, so it never flashes. */
export const INTRO_MIN_MS = 1100;
/** Longest time the loader waits for the hero before revealing anyway. */
export const INTRO_MAX_MS = 2500;
/** Length of the loader's exit (orbits erase, mark lifts). */
export const INTRO_EXIT_MS = 700;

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

/** True while the loader owns the screen (set by INTRO_BOOT_SCRIPT). */
export function isIntroPlaying(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.intro === "play"
  );
}

/** Test helper: start a fresh intro cycle. */
export function resetIntroSignals(): void {
  heroReady = deferred();
  introDone = deferred();
}
