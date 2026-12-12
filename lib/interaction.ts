/**
 * Defers non-essential work (analytics, session replay) until the visitor
 * first does something, so it never competes with the first paint and
 * hydration. Lighthouse and other audits never interact, so third-party
 * scripts that wait here stay out of their load trace too.
 */

const EVENTS = [
  "pointerdown",
  "pointermove",
  "keydown",
  "touchstart",
  "wheel",
  "scroll",
] as const;

/** Longest the deferred work waits for an idle moment once it is due. */
const IDLE_TIMEOUT_MS = 2000;

/**
 * Runs `callback` once, on the first pointer, key, touch, wheel or scroll
 * event, or after `timeoutMs` when given, and then at the next idle moment
 * (so it doesn't land in the middle of the swipe that triggered it).
 * Returns a cleanup that cancels it.
 */
export function onFirstInteraction(
  callback: () => void,
  timeoutMs?: number
): () => void {
  if (typeof window === "undefined") return () => {};
  let done = false;
  let cancelled = false;
  let timer = 0;
  let idle = 0;

  const cleanup = () => {
    EVENTS.forEach((type) => window.removeEventListener(type, fire, true));
    window.clearTimeout(timer);
  };
  const run = () => {
    if (!cancelled) callback();
  };
  function fire() {
    if (done) return;
    done = true;
    cleanup();
    if (typeof window.requestIdleCallback === "function") {
      idle = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
    } else {
      run();
    }
  }

  EVENTS.forEach((type) =>
    window.addEventListener(type, fire, { capture: true, passive: true })
  );
  if (timeoutMs !== undefined) timer = window.setTimeout(fire, timeoutMs);
  return () => {
    done = true;
    cancelled = true;
    cleanup();
    if (idle) window.cancelIdleCallback?.(idle);
  };
}
