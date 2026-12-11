"use client";

import Link from "next/link";
import {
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
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { getLenis } from "@/components/layout/SmoothScroll";
import { markHeroReady, whenIntroDone } from "@/lib/intro";
import {
  STOPS,
  buildStill,
  buildWorld,
  cameraStop,
  project,
  viewProjection,
  type Still,
} from "@/lib/gpu/worldLayout";
import type { WorldPalette, WorldScene } from "@/lib/gpu/worldScene";
import type { HeroData, LoopStage } from "@/types";

/** Scroll share spent on the headline before the camera starts flying. */
const LEAD = 0.1;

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

const hexToRgb = (hex: string): [number, number, number] => {
  const value = hex.trim().replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((c) => c + c)
          .join("")
      : value;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0.8, 0.86, 0.9];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

function readPalette(): WorldPalette {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string) => hexToRgb(css.getPropertyValue(name));
  return {
    world: read("--color-world"),
    clay: read("--color-clay"),
    accent: read("--color-primary"),
    signal: read("--color-signal"),
    shade: read("--color-world-shade"),
  };
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The overview as SVG: server-rendered, and the no-WebGPU picture. */
function WorldStill({ still, className }: { still: Still; className: string }) {
  return (
    <svg
      className={`world-still ${className}`}
      viewBox={`0 0 ${still.width} ${still.height}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter
          id={`${className}-blur`}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
        >
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <g className="world-still-shadow" filter={`url(#${className}-blur)`}>
        {still.shadows.map((points, i) => (
          <polygon key={i} points={points} />
        ))}
      </g>
      {still.faces.map((face, i) => (
        <polygon
          key={i}
          points={face.points}
          className={`world-${face.kind}-${face.shade}`}
        />
      ))}
      {still.beams.map(([ax, ay, bx, by], i) => (
        <line key={i} x1={ax} y1={ay} x2={bx} y2={by} className="world-beam" />
      ))}
    </svg>
  );
}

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
 * stage with CSS. Under reduced motion nothing is pinned: the still, the
 * headline and the stages simply stack.
 */
export default function HeroWorld({
  hero,
  stages,
  stepsLabel,
}: HeroWorldProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<WorldScene | null>(null);
  const reduce = useReducedMotion();
  const [live, setLive] = useState(false);
  const [active, setActive] = useState(-1);

  const stills = useMemo(() => {
    const world = buildWorld();
    return {
      wide: buildStill(world, 1600, 900),
      narrow: buildStill(world, 900, 1600),
    };
  }, []);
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
    (p) => 1 - ramp(p, 0, LEAD * 0.75)
  );
  const heroY = useTransform(
    scrollYProgress,
    (p) => -48 * ramp(p, 0, LEAD * 0.75)
  );
  const heroVisibility = useTransform(scrollYProgress, (p) =>
    p < LEAD * 0.75 ? "visible" : "hidden"
  );
  const stepsOpacity = useTransform(scrollYProgress, (p) =>
    ramp(p, LEAD * 0.6, LEAD * 1.1)
  );
  const stepsVisibility = useTransform(scrollYProgress, (p) =>
    p > LEAD * 0.6 ? "visible" : "hidden"
  );

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    const position = storyAt(progress);
    sceneRef.current?.setStory(position);
    setActive(stageAt(position));
  });

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    if (prefersReducedMotion() || !("gpu" in navigator)) {
      if (document.fonts) {
        document.fonts.ready.then(markHeroReady, markHeroReady);
      } else {
        markHeroReady();
      }
      return;
    }

    let scene: WorldScene | null = null;
    let disposed = false;
    let visible = true;
    const cleanups: Array<() => void> = [];

    const sync = () => {
      if (!scene) return;
      if (visible && document.visibilityState === "visible") scene.start();
      else scene.stop();
    };

    const toNdc = (clientX: number, clientY: number) => {
      const rect = stage.getBoundingClientRect();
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
        const { createWorldScene } = await import("@/lib/gpu/worldScene");
        const rect = stage.getBoundingClientRect();
        const memory =
          (navigator as Navigator & { deviceMemory?: number }).deviceMemory ??
          8;
        const created = await createWorldScene(canvas, {
          palette: readPalette(),
          lite: memory <= 4,
        });
        if (disposed) {
          created.destroy();
          return;
        }
        scene = created;
        sceneRef.current = created;
        scene.resize(rect.width, rect.height, window.devicePixelRatio || 1);
        scene.setStory(storyAt(scrollYProgress.get()));
        sync();
        await scene.firstFrame;
        if (disposed) return;
        setLive(true);
        markHeroReady();
        await whenIntroDone();
        scene?.reveal();
      } catch (error) {
        // No adapter, a lost device or a shader the driver refused: the
        // SVG still stays as the picture.
        console.warn("[world] WebGPU scene unavailable:", error);
        markHeroReady();
      }
    })();

    const resizeObserver = new ResizeObserver(([entry]) => {
      if (!entry || !scene) return;
      const { width, height } = entry.contentRect;
      scene.resize(width, height, window.devicePixelRatio || 1);
    });
    resizeObserver.observe(stage);
    cleanups.push(() => resizeObserver.disconnect());

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      sync();
    });
    intersectionObserver.observe(stage);
    cleanups.push(() => intersectionObserver.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    const onMove = (event: PointerEvent) => {
      if (!scene || event.pointerType === "touch") return;
      const point = toNdc(event.clientX, event.clientY);
      scene.setPointer(point.inside ? { x: point.x, y: point.y } : null);
    };
    const onLeave = () => scene?.setPointer(null);
    const onDown = (event: PointerEvent) => {
      if (!scene) return;
      const target = event.target as Element | null;
      if (target?.closest("a, button, input, textarea")) return;
      const point = toNdc(event.clientX, event.clientY);
      scene.poke({ x: point.x, y: point.y });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    stage.addEventListener("pointerdown", onDown);
    cleanups.push(() => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("pointerdown", onDown);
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
    if (!section) return;
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    const progress = LEAD + ((index + 1) / (STOPS - 1)) * (1 - LEAD - 0.04);
    const y = top + travel * progress;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y);
    else window.scrollTo({ top: y, behavior: "smooth" });
  };

  const zoomed = !live && active >= 0 ? focus[active] : undefined;
  const stillStyle: CSSProperties | undefined = zoomed
    ? {
        transformOrigin: `${zoomed.x * 100}% ${zoomed.y * 100}%`,
        transform: `translate(${(0.66 - zoomed.x) * 100}%, ${(0.42 - zoomed.y) * 100}%) scale(2.1)`,
      }
    : undefined;

  const staticLayout = reduce === true;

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
          className="world-view"
          data-live={live ? "" : undefined}
          aria-hidden="true"
        >
          <div className="world-still-wrap" style={stillStyle}>
            <WorldStill still={stills.wide} className="world-still-wide" />
            <WorldStill still={stills.narrow} className="world-still-narrow" />
          </div>
          <canvas ref={canvasRef} className="world-canvas" />
        </div>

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
              className="display mt-5"
              style={{ "--enter-i": 1 } as CSSProperties}
            >
              {hero.headline.map((line, i) => (
                <span key={i} className="block">
                  {line}
                </span>
              ))}
            </h1>
            <p
              className="text-text-secondary mt-6 max-w-[46ch] text-lg leading-snug md:text-xl"
              style={{ "--enter-i": 2 } as CSSProperties}
            >
              {hero.summary}
            </p>
            <div
              className="mt-8 flex flex-wrap justify-center gap-3"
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
              const current = staticLayout || active === i;
              return (
                <li key={stage.title} data-current={current ? "" : undefined}>
                  <button
                    type="button"
                    className="world-step"
                    aria-current={active === i ? "step" : undefined}
                    onClick={() => goTo(i)}
                  >
                    {!staticLayout && (
                      <StepFill progress={scrollYProgress} index={i} />
                    )}
                    <span className="world-step-index">
                      {String(i + 1).padStart(2, "0")}
                    </span>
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
