"use client";

import { useEffect, type CSSProperties } from "react";
import {
  INTRO_EXIT_MS,
  INTRO_MIN_MS,
  markIntroDone,
  whenHeroReady,
  whenIntroLeaves,
} from "@/lib/intro";

let activeLoaders = 0;

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

/**
 * First-visit intro, after vectrfl.com: a short arc of tilted squares spins
 * in the middle while two dotted orbits draw in. There is no progress number:
 * the loader lifts when the hero's WebGPU scene has drawn its first frame (or
 * knows it has none), but not before INTRO_MIN_MS. The boot script lifts it
 * sooner if the visitor scrolls, taps or types, and at INTRO_MAX_MS at the
 * latest.
 *
 * Its markup is server-rendered and hidden by CSS unless the boot script
 * (INTRO_BOOT_SCRIPT, in the root layout) marked this visit with
 * `data-intro="play"`, so repeat visits never flash it.
 */
export default function IntroLoader() {
  useEffect(() => {
    const html = document.documentElement;
    // Not `isIntroPlaying()`: the boot script may have sent the loader off
    // before React got here, and its exit still has to be cleaned up.
    if (!html.dataset.intro) {
      markIntroDone();
      return;
    }

    let cancelled = false;

    (async () => {
      // performance.now() counts from navigation start, which is when the
      // CSS animation began, so the floor holds across slow hydration.
      const ready = whenHeroReady().then(() =>
        wait(INTRO_MIN_MS - performance.now())
      );
      await Promise.race([whenIntroLeaves(), ready]);
      if (cancelled) return;
      html.dataset.intro = "out";
      markIntroDone();
      await wait(INTRO_EXIT_MS);
      if (cancelled) return;
      delete html.dataset.intro;
    })();

    activeLoaders++;
    return () => {
      cancelled = true;
      activeLoaders--;
      // React may remount straight away (Strict Mode); only a real unmount,
      // e.g. navigating away mid-intro, should release the page.
      setTimeout(() => {
        if (activeLoaders > 0) return;
        delete html.dataset.intro;
        markIntroDone();
      }, 0);
    };
  }, []);

  return (
    <>
      <div className="intro" aria-hidden="true" data-testid="intro-loader">
        <svg className="intro-orbit intro-orbit-outer" viewBox="0 0 1500 800">
          <defs>
            <mask id="intro-mask-outer">
              <ellipse
                cx="750"
                cy="400"
                rx="749"
                ry="399"
                pathLength={1}
                className="intro-draw"
              />
            </mask>
          </defs>
          <ellipse
            cx="750"
            cy="400"
            rx="749"
            ry="399"
            mask="url(#intro-mask-outer)"
          />
        </svg>
        <svg className="intro-orbit intro-orbit-inner" viewBox="0 0 800 800">
          <defs>
            <mask id="intro-mask-inner">
              <circle
                cx="400"
                cy="400"
                r="399"
                pathLength={1}
                className="intro-draw intro-draw-late"
              />
            </mask>
          </defs>
          <circle cx="400" cy="400" r="399" mask="url(#intro-mask-inner)" />
        </svg>
        <div className="intro-mark">
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              className="intro-square"
              style={{ "--i": i } as CSSProperties}
            />
          ))}
        </div>
      </div>
    </>
  );
}
