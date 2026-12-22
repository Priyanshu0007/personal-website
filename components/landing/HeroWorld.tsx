"use client";

import Link from "next/link";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  motion,
  type MotionValue,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "framer-motion";
import { SHORT_LANDSCAPE, useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { ArrowUpRight } from "lucide-react";
import { getLenis } from "@/components/layout/SmoothScroll";
import {
  isIntroPlaying,
  markHeroReady,
  markWorldGpu,
  whenIntroDone,
} from "@/lib/intro";
import {
  STOPS,
  buildStill,
  buildWorld,
  cameraStop,
  project,
  viewProjection,
  type Still,
} from "@/lib/gpu/worldLayout";
import type { WorldScene } from "@/lib/gpu/worldScene";
import { readPalette } from "@/lib/gpu/palette";
import { hasWebGPU } from "@/lib/gpu/support";
import type { HeroData, LoopStage } from "@/types";

/**
 * Scroll share spent before the camera starts flying: the headline fades
 * out first, then the overview holds for a moment as a map of the loop,
 * with every district labelled.
 */
const LEAD = 0.17;
/** Scroll share over which the headline fades out. */
const HEADLINE_OUT = 0.075;

/** Scroll progress (0..1 of the pinned section) → story position. */
export function storyAt(progress: number): number {
  const t = Math.min(Math.max((progress - LEAD) / (1 - LEAD - 0.04), 0), 1);
  return t * (STOPS - 1);
}

/** 0 before `from`, 1 after `to`, linear between. */
const ramp = (p: number, from: number, to: number) =>
  Math.min(Math.max((p - from) / (to - from), 0), 1);

/** The stage the stepper highlights at a story position (-1: none yet). */
export function stageAt(position: number): number {
  if (position < 0.5) return -1;
  return Math.min(STOPS - 2, Math.round(position) - 1);
}

/**
 * Phone stepper segment: fills while its stage is the current one, so the
 * bar reads as a progress track for the whole flight.
 */
function StepFill({
  progress,
  index,
}: {
  progress: MotionValue<number>;
  index: number;
}) {
  const scaleX = useTransform(progress, (p) =>
    ramp(storyAt(p), index + 0.5, Math.min(index + 1.5, STOPS - 1))
  );
  return (
    <span className="world-step-track" aria-hidden="true">
      <motion.span className="world-step-fill" style={{ scaleX }} />
    </span>
  );
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Two-digit stage number: 01, 02… */
const stageNumber = (i: number) => String(i + 1).padStart(2, "0");

const escapeText = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The still's shapes as one markup string. Hundreds of polygons as React
 * elements meant hundreds of fibers to create and hydrate on every load;
 * as inner HTML they are parsed once, by the browser. Deterministic, so the
 * server and client strings match.
 */
export function stillMarkup(
  still: Still,
  id: string,
  titles: readonly string[]
): string {
  const shadows = still.shadows
    .map((points) => `<polygon points="${points}"/>`)
    .join("");
  const faces = still.faces
    .map(
      (face) =>
        `<polygon points="${face.points}" class="world-${face.kind}-${face.shade}"/>`
    )
    .join("");
  const labels = still.labels
    .map(
      ([x, y], i) =>
        `<text x="${x}" y="${y}" class="world-still-label">${stageNumber(i)} ${escapeText(titles[i] ?? "")}</text>`
    )
    .join("");
  return (
    `<defs><filter id="${id}-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter></defs>` +
    `<g class="world-still-shadow" filter="url(#${id}-blur)">${shadows}</g>` +
    faces +
    labels
  );
}

/**
 * The overview as SVG: server-rendered, and the no-WebGPU picture.
 * Memoised: the hero re-renders whenever the current stage changes,
 * mid-flight. The animated way back sits in its own small SVG layered on
 * top, so its marching dots repaint only themselves, not the whole picture.
 */
const WorldStill = memo(function WorldStill({
  still,
  className,
  titles,
}: {
  still: Still;
  className: string;
  titles: string[];
}) {
  const viewBox = `0 0 ${still.width} ${still.height}`;
  const markup = useMemo(
    () => stillMarkup(still, className, titles),
    [still, className, titles]
  );
  return (
    <>
      <svg
        className={`world-still ${className}`}
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      <svg
        className={`world-still world-still-arcs ${className}`}
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        {still.arcs.map((points, i) => (
          <polyline key={i} points={points} className="world-arc" />
        ))}
      </svg>
    </>
  );
});

/**
 * Where each district sits in the wide still (fractions of its box), so the
 * no-WebGPU fallback can zoom the picture toward the active stage.
 */
function districtFocus(): Array<{ x: number; y: number }> {
  const world = buildWorld();
  const aspect = 16 / 9;
  const m = viewProjection(cameraStop(world, 0, aspect), aspect);
  return world.districts.map((district) => {
    const [x, y] = project(m, [district.x, 0.8, district.z]);
    return { x: (x + 1) / 2, y: (1 - y) / 2 };
  });
}

interface HeroWorldProps {
  hero: HeroData;
  stages: LoopStage[];
  stepsLabel: string;
}

/**
 * The landing hero, after vectrfl.com: a matte clay city rendered with
 * WebGPU (TypeGPU) fills the screen behind a centred headline. The section
 * is pinned while it scrolls: the camera flies from the overview to each
 * district (Plan, Build, Ship, Measure) and a stepper tells the story. The
 * pointer tilts the camera and lifts the building under it; a click sends a
 * ripple across the ground.
 *
 * Without WebGPU the server-rendered SVG still stays, zooming toward each
 * stage with CSS. Under reduced motion, and on a phone held sideways (too
 * short for a pinned screen), nothing is pinned: the picture, the headline
 * and the stages simply stack.
 */
export default function HeroWorld({
  hero,
  stages,
  stepsLabel,
}: HeroWorldProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  /** The picture: taller than the stage while a phone's toolbar shows. */
  const viewRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const reduce = usePrefersReducedMotion();
  const short = useMediaQuery(SHORT_LANDSCAPE);
  const staticLayout = reduce || short;
  const [live, setLive] = useState(false);
  const [active, setActive] = useState(-1);

  const labelRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const world = useMemo(() => buildWorld(), []);
  const stills = useMemo(
    () => ({
      wide: buildStill(world, 1600, 900),
      narrow: buildStill(world, 900, 1600),
    }),
    [world]
  );
  const titles = useMemo(() => stages.map((stage) => stage.title), [stages]);
  const focus = useMemo(() => districtFocus(), []);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  // Function transforms on purpose: Framer Motion hands range transforms of
  // opacity to a native ViewTimeline, whose range starts as the section
  // enters the viewport, so the headline loaded at two-thirds opacity.
  const heroOpacity = useTransform(
    scrollYProgress,
    (p) => 1 - ramp(p, 0, HEADLINE_OUT)
  );
  const heroY = useTransform(
    scrollYProgress,
    (p) => -48 * ramp(p, 0, HEADLINE_OUT)
  );
  const heroVisibility = useTransform(scrollYProgress, (p) =>
    p < HEADLINE_OUT ? "visible" : "hidden"
  );
  // The district labels and the legend come in as the headline leaves;
  // the stepper waits for the camera, so the map is clear.
  const stepsOpacity = useTransform(scrollYProgress, (p) =>
    ramp(p, LEAD - 0.03, LEAD + 0.01)
  );
  const stepsVisibility = useTransform(scrollYProgress, (p) =>
    p > LEAD - 0.03 ? "visible" : "hidden"
  );
  const storyOpacity = useTransform(scrollYProgress, (p) =>
    ramp(p, HEADLINE_OUT * 0.8, HEADLINE_OUT * 1.5)
  );
  const storyVisibility = useTransform(scrollYProgress, (p) =>
    p > HEADLINE_OUT * 0.8 ? "visible" : "hidden"
  );

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    const position = staticLayout ? 0 : storyAt(progress);
    sceneRef.current?.setStory(position);
    setActive(stageAt(position));
    // The still's own station labels wait for the headline to leave, like
    // the live ones: under it they print through the copy.
    stageRef.current?.toggleAttribute(
      "data-story",
      !staticLayout && progress > HEADLINE_OUT
    );
  });

  // Turning the phone swaps the layouts mid-story: the unpinned one shows
  // the overview, the pinned one picks the story up where the scroll is.
  useEffect(() => {
    sceneRef.current?.setStory(
      staticLayout ? 0 : storyAt(scrollYProgress.get())
    );
  }, [staticLayout, live, scrollYProgress]);

  useEffect(() => {
    const stage = stageRef.current;
    const view = viewRef.current;
    const canvas = canvasRef.current;
    if (!stage || !view || !canvas) return;

    let scene: WorldScene | null = null;
    let visible = true;
    const sync = () => {
      if (!scene) return;
      if (visible && document.visibilityState === "visible") scene.start();
      else scene.stop();
    };
    // Off screen, the still's CSS animation pauses too (`data-idle`).
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      stage.toggleAttribute("data-idle", !visible);
      sync();
    });
    intersectionObserver.observe(stage);

    const keepStill = () => {
      markWorldGpu(false);
      if (document.fonts) {
        document.fonts.ready.then(markHeroReady, markHeroReady);
      } else {
        markHeroReady();
      }
    };
    if (prefersReducedMotion() || !("gpu" in navigator)) {
      keepStill();
      return () => intersectionObserver.disconnect();
    }

    let disposed = false;
    const size = { width: 0, height: 0 };
    {
      const rect = view.getBoundingClientRect();
      size.width = rect.width;
      size.height = rect.height;
    }
    const cleanups: Array<() => void> = [
      () => intersectionObserver.disconnect(),
    ];

    const toNdc = (clientX: number, clientY: number) => {
      const rect = view.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((clientY - rect.top) / rect.height) * 2,
        inside:
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom,
      };
    };

    (async () => {
      try {
        // No usable adapter: keep the still, and skip downloading TypeGPU.
        if (!(await hasWebGPU())) {
          if (!disposed) keepStill();
          return;
        }
        if (disposed) return;
        const { createWorldScene } = await import("@/lib/gpu/worldScene");
        const rect = view.getBoundingClientRect();
        const memory =
          (navigator as Navigator & { deviceMemory?: number }).deviceMemory ??
          8;
        // Phones render lighter too: iPhones never report deviceMemory,
        // and a full-screen, high-density canvas cost them frames.
        const touch = window.matchMedia("(pointer: coarse)").matches;
        const created = await createWorldScene(canvas, {
          palette: readPalette(),
          lite: memory <= 4 || touch,
        });
        if (disposed) {
          created.destroy();
          return;
        }
        scene = created;
        sceneRef.current = created;
        scene.resize(rect.width, rect.height, window.devicePixelRatio || 1);
        scene.setFrameListener((viewProj) => {
          const { width, height } = size;
          world.districts.forEach((district, i) => {
            const label = labelRefs.current[i];
            if (!label) return;
            const [x, y] = project(viewProj, district.label);
            const px = ((x + 1) / 2) * width;
            const py = ((1 - y) / 2) * height;
            label.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
          });
        });
        scene.setStory(storyAt(scrollYProgress.get()));
        // The buildings rise out of the ground as the intro loader lifts.
        // With no loader up (a client navigation back here, a reload later
        // in the session, or a visitor who scrolled it away before the scene
        // was ready) they must already stand on the first frame: rising in
        // plain view read as the scene breaking apart and rebuilding.
        if (!isIntroPlaying()) scene.reveal(true);
        sync();
        await scene.firstFrame;
        if (disposed) return;
        setLive(true);
        markWorldGpu(true);
        markHeroReady();
        await whenIntroDone();
        scene?.reveal();
      } catch (error) {
        // No adapter, a lost device or a shader the driver refused: the
        // SVG still stays as the picture.
        console.warn("[world] WebGPU scene unavailable:", error);
        markWorldGpu(false);
        markHeroReady();
      }
    })();

    const resizeObserver = new ResizeObserver(([entry]) => {
      if (!entry || !scene) return;
      const { width, height } = entry.contentRect;
      size.width = width;
      size.height = height;
      scene.resize(width, height, window.devicePixelRatio || 1);
    });
    resizeObserver.observe(view);
    cleanups.push(() => resizeObserver.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    const onMove = (event: PointerEvent) => {
      if (!scene || event.pointerType === "touch") return;
      const point = toNdc(event.clientX, event.clientY);
      scene.setPointer(point.inside ? { x: point.x, y: point.y } : null);
    };
    const onLeave = () => scene?.setPointer(null);
    const pokeAt = (event: MouseEvent) => {
      if (!scene) return;
      const target = event.target as Element | null;
      if (target?.closest("a, button, input, textarea")) return;
      const point = toNdc(event.clientX, event.clientY);
      scene.poke({ x: point.x, y: point.y });
    };
    // A mouse pokes as it presses. A finger pokes only on a tap: every
    // swipe starts with a pointerdown, and a ripple on each one made
    // scrolling on phones look like it stuttered.
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "touch") pokeAt(event);
    };
    const onTap = (event: MouseEvent) => {
      if ((event as PointerEvent).pointerType === "touch") pokeAt(event);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("click", onTap);
    cleanups.push(() => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("click", onTap);
    });

    const themeObserver = new MutationObserver(() => {
      scene?.setPalette(readPalette());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    cleanups.push(() => themeObserver.disconnect());

    return () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
      scene?.destroy();
      scene = null;
      sceneRef.current = null;
      setLive(false);
    };
    // The scroll motion value is stable for the section's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Scrolls the pinned section to a stage's camera stop. */
  const goTo = (index: number) => {
    const section = sectionRef.current;
    // Unpinned, every step is already on the page.
    if (!section || staticLayout) return;
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    const progress = LEAD + ((index + 1) / (STOPS - 1)) * (1 - LEAD - 0.04);
    const y = top + travel * progress;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y);
    else window.scrollTo({ top: y, behavior: "smooth" });
  };

  const zoomed =
    !live && !staticLayout && active >= 0 ? focus[active] : undefined;
  const stillStyle: CSSProperties | undefined = zoomed
    ? {
        transformOrigin: `${zoomed.x * 100}% ${zoomed.y * 100}%`,
        transform: `translate(${(0.66 - zoomed.x) * 100}%, ${(0.42 - zoomed.y) * 100}%) scale(2.1)`,
      }
    : undefined;

  // The stepper fades in while the camera is still on its way to the first
  // stage. It opens on that stage: with none, phones showed an empty card.
  const openStep = Math.max(active, 0);

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="world"
      data-static={staticLayout ? "" : undefined}
      aria-labelledby="hero-title"
    >
      <div className="world-stage" ref={stageRef}>
        <div
          ref={viewRef}
          className="world-view"
          data-live={live ? "" : undefined}
          aria-hidden="true"
        >
          <div className="world-still-wrap" style={stillStyle}>
            <WorldStill
              still={stills.wide}
              className="world-still-wide"
              titles={titles}
            />
            <WorldStill
              still={stills.narrow}
              className="world-still-narrow"
              titles={titles}
            />
          </div>
          <canvas ref={canvasRef} className="world-canvas" />
          {live && !staticLayout && (
            <motion.div
              className="world-labels"
              style={{ opacity: storyOpacity, visibility: storyVisibility }}
            >
              {titles.map((title, i) => (
                <span
                  key={title}
                  ref={(node) => {
                    labelRefs.current[i] = node;
                  }}
                  className="world-label"
                  data-current={active === i ? "" : undefined}
                >
                  <span className="world-label-index">{stageNumber(i)}</span>
                  {title}
                </span>
              ))}
            </motion.div>
          )}
        </div>

        {!staticLayout && (
          <motion.p
            className="world-legend"
            style={{ opacity: storyOpacity, visibility: storyVisibility }}
          >
            <span className="world-legend-swatch" aria-hidden="true" />
            {hero.storyHint}
          </motion.p>
        )}

        <motion.div
          className="world-hero"
          style={
            staticLayout
              ? undefined
              : { opacity: heroOpacity, y: heroY, visibility: heroVisibility }
          }
        >
          <div
            data-enter
            className="container flex flex-col items-center text-center"
          >
            <p className="eyebrow" style={{ "--enter-i": 0 } as CSSProperties}>
              {hero.eyebrow}
            </p>
            <h1
              id="hero-title"
              className="display world-title"
              style={{ "--enter-i": 1 } as CSSProperties}
            >
              {hero.headline.map((line, i) => (
                <span key={i} className="block">
                  {line}
                </span>
              ))}
            </h1>
            <p
              className="world-summary"
              style={{ "--enter-i": 2 } as CSSProperties}
            >
              {hero.summary}
            </p>
            <div
              className="world-cta"
              style={{ "--enter-i": 3 } as CSSProperties}
            >
              <Link
                href={hero.ctaPrimary.href}
                id="hero-cta-primary"
                className="btn btn-primary"
              >
                {hero.ctaPrimary.label}
                <ArrowUpRight aria-hidden="true" className="btn-icon" />
              </Link>
              <Link
                href={hero.ctaSecondary.href}
                id="hero-cta-secondary"
                className="btn btn-ghost"
              >
                {hero.ctaSecondary.label}
              </Link>
            </div>
          </div>
          {!staticLayout && (
            <button
              type="button"
              className="world-scroll-hint"
              onClick={() => goTo(0)}
            >
              {hero.scrollHint}
            </button>
          )}
        </motion.div>

        <motion.nav
          aria-label={stepsLabel}
          className="world-steps"
          style={
            staticLayout
              ? undefined
              : { opacity: stepsOpacity, visibility: stepsVisibility }
          }
        >
          <ol>
            {stages.map((stage, i) => {
              const current = staticLayout || openStep === i;
              return (
                <li key={stage.title} data-current={current ? "" : undefined}>
                  <button
                    type="button"
                    className="world-step"
                    aria-current={
                      !staticLayout && active === i ? "step" : undefined
                    }
                    onClick={() => goTo(i)}
                  >
                    {!staticLayout && (
                      <StepFill progress={scrollYProgress} index={i} />
                    )}
                    <span className="world-step-index">{stageNumber(i)}</span>
                    <span className="world-step-title">{stage.title}</span>
                  </button>
                  <div className="world-step-body">
                    <div className="overflow-hidden">
                      <p>{stage.body}</p>
                      <ul
                        className="world-step-tools"
                        aria-label={`${stage.title} tools`}
                      >
                        {stage.tools.slice(0, 4).map((tool) => (
                          <li key={tool}>{tool}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </motion.nav>

        {!staticLayout && (
          <p className="world-interact-hint" aria-hidden="true">
            {hero.interactHint}
          </p>
        )}
      </div>
    </section>
  );
}
