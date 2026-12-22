"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Bike, Dumbbell, Gamepad2, Waves } from "lucide-react";
import { getLenis } from "@/components/layout/SmoothScroll";
import { readPalette } from "@/lib/gpu/palette";
import { hasWebGPU } from "@/lib/gpu/support";
import { SHORT_LANDSCAPE, useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import type { HobbyScene } from "@/lib/gpu/hobbyScene";
import type { HobbyIcon, OffTheClockData } from "@/types";

const ICONS: Record<HobbyIcon, typeof Waves> = {
  waves: Waves,
  bike: Bike,
  gamepad: Gamepad2,
  dumbbell: Dumbbell,
};

/** Window corner radius, CSS px; the shader masks to the same curve. */
const WINDOW_RADIUS = 18;

function weakDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4;
}

/** Share of each step, at either end, where the card holds still. */
const HOLD = 0.08;

/**
 * Scroll progress (0..1 over the pinned stretch) to the wheel's turn
 * (0..count-1, one unit per card). Each step eases in and out, so every
 * card settles upright at the top for a moment before the next one comes.
 */
export function wheelTurn(progress: number, count: number) {
  const steps = Math.max(count - 1, 0);
  const x = Math.min(Math.max(progress, 0), 1) * steps;
  const whole = Math.min(Math.floor(x), Math.max(steps - 1, 0));
  const t = Math.min(Math.max((x - whole - HOLD) / (1 - 2 * HOLD), 0), 1);
  return Math.min(whole + t * t * (3 - 2 * t), steps);
}

/** Wheel step in degrees, as `--wheel-step` sets it for this viewport. */
function readStep(stage: HTMLElement) {
  const value = parseFloat(
    getComputedStyle(stage).getPropertyValue("--wheel-step")
  );
  return Number.isFinite(value) && value > 0 ? value : 20;
}

/**
 * One card on the wheel: turned `(index - turn) * step` degrees about the
 * wheel's axis (its `transform-origin`, `--wheel-r` below its top edge).
 * Framer writes the transform straight onto the card, so a frame restyles
 * nothing else.
 */
function WheelCard({
  index,
  turn,
  step,
  wheel,
  hobby,
  children,
}: {
  index: number;
  turn: MotionValue<number>;
  step: number;
  wheel: boolean;
  hobby: HobbyIcon;
  children: ReactNode;
}) {
  const rotate = useTransform(turn, (t) => (index - t) * step);
  return (
    <motion.li
      className="hobby-card"
      data-hobby={hobby}
      style={
        wheel
          ? ({ "--hobby-i": index, rotate } as unknown as CSSProperties)
          : ({ "--hobby-i": index } as CSSProperties)
      }
    >
      {children}
    </motion.li>
  );
}

/**
 * "Off the clock": one card per hobby, each topped by a small living window
 * (pool, ride, pixel night, heart-rate trace) drawn by `lib/gpu/hobbyScene`,
 * one canvas per window.
 *
 * The cards ride a big wheel: the section pins while you scroll, the wheel
 * turns one card at a time and each card settles upright at the top, along
 * a ring of tick marks that lights up in the current hobby's colour. The
 * turn follows the scroll through a spring, so the wheel glides between
 * scroll ticks instead of stepping with them; clicking a card turns the
 * wheel to it. Under reduced motion, and on a phone held sideways, it is a
 * plain grid. The GPU only starts once the section is near the viewport and only
 * draws the windows that are on screen. Without WebGPU each window keeps its
 * CSS art; under reduced motion it gets a single still frame.
 */
export default function OffTheClock({ data }: { data: OffTheClockData }) {
  const reduce = usePrefersReducedMotion();
  // A phone on its side can't fit a card between the bars: no wheel there.
  const short = useMediaQuery(SHORT_LANDSCAPE);
  const plain = reduce || short;
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [step, setStep] = useState(20);
  const count = data.hobbies.length;

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  const target = useTransform(scrollYProgress, (p) => wheelTurn(p, count));
  const turn = useSpring(target, {
    stiffness: 110,
    damping: 24,
    mass: 0.6,
    restDelta: 0.0005,
  });
  useMotionValueEvent(turn, "change", (value) => {
    const stage = stageRef.current;
    if (!stage || plain) return;
    const current = String(Math.round(value));
    if (stage.dataset.active !== current) stage.dataset.active = current;
  });

  // The step angle lives in CSS (it changes with the viewport).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => setStep(readStep(stage));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Back to the start when the wheel gives way to the grid.
  useEffect(() => {
    if (plain) stageRef.current?.setAttribute("data-active", "0");
  }, [plain]);

  // Click a card: turn the wheel until it is upright at the top.
  useEffect(() => {
    const board = boardRef.current;
    const section = sectionRef.current;
    if (!board || !section || plain) return;
    const onClick = (event: MouseEvent) => {
      const card = (event.target as Element | null)?.closest(".hobby-card");
      if (!card || (event.target as Element).closest("a, button")) return;
      const index = Array.from(board.querySelectorAll(".hobby-card")).indexOf(
        card
      );
      const travel = section.offsetHeight - window.innerHeight;
      if (index < 0 || travel <= 0 || count < 2) return;
      const top =
        section.getBoundingClientRect().top +
        window.scrollY +
        (index / (count - 1)) * travel;
      const lenis = getLenis();
      if (lenis) lenis.scrollTo(top, { duration: 1.1 });
      else window.scrollTo({ top, behavior: "smooth" });
    };
    board.addEventListener("click", onClick);
    return () => board.removeEventListener("click", onClick);
  }, [count, plain]);

  useEffect(() => {
    const boardEl = boardRef.current;
    if (!boardEl || !("gpu" in navigator)) return;
    const board: HTMLDivElement = boardEl;
    const windows = Array.from(
      board.querySelectorAll<HTMLElement>(".hobby-window")
    );
    const canvases = Array.from(
      board.querySelectorAll<HTMLCanvasElement>(".hobby-canvas")
    );
    if (canvases.length === 0) return;

    let scene: HobbyScene | null = null;
    let disposed = false;
    let started = false;
    let visible = false;
    const shown = windows.map(() => true);
    let tapTimer = 0;
    const cleanups: Array<() => void> = [];

    const measure = () => scene?.resize(window.devicePixelRatio || 1);

    const sync = () => {
      if (!scene) return;
      if (visible && document.visibilityState === "visible") scene.start();
      else scene.stop();
    };

    const boot = async () => {
      started = true;
      try {
        // No usable adapter: the CSS art stays, and TypeGPU isn't fetched.
        if (!(await hasWebGPU()) || disposed) return;
        const { createHobbyScene } = await import("@/lib/gpu/hobbyScene");
        const created = await createHobbyScene(canvases, {
          palette: readPalette(),
          lite: weakDevice(),
          still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          radius: WINDOW_RADIUS,
        });
        if (disposed) {
          created.destroy();
          return;
        }
        scene = created;
        measure();
        shown.forEach((on, i) => created.setVisible(i, on));
        sync();
        await scene.firstFrame;
        if (!disposed) setLive(true);
      } catch (error) {
        // No adapter, a lost device or a refused shader: the CSS art stays.
        console.warn("[hobbies] WebGPU scene unavailable:", error);
      }
    };

    const intersection = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? false;
        if (visible && !started) void boot();
        sync();
      },
      { rootMargin: "200px 0px" }
    );
    intersection.observe(board);
    cleanups.push(() => intersection.disconnect());

    // Windows that have turned off the stage aren't drawn.
    const perWindow = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const index = windows.indexOf(entry.target as HTMLElement);
        if (index < 0) continue;
        shown[index] = entry.isIntersecting;
        scene?.setVisible(index, entry.isIntersecting);
      }
    });
    windows.forEach((el) => perWindow.observe(el));
    cleanups.push(() => perWindow.disconnect());

    const resize = new ResizeObserver(() => measure());
    windows.forEach((el) => resize.observe(el));
    cleanups.push(() => resize.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    // Pointer in the window's own (unrotated) space: offsetX/Y already
    // undo the card's turn.
    const pointAt = (event: PointerEvent | MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const win = target?.closest<HTMLElement>(".hobby-window");
      if (!win || target !== win) return null;
      const index = windows.indexOf(win);
      if (index < 0 || win.clientWidth === 0 || win.clientHeight === 0) {
        return null;
      }
      return {
        index,
        u: event.offsetX / win.clientWidth,
        v: event.offsetY / win.clientHeight,
      };
    };
    const cardAt = (event: Event) => {
      const card = (event.target as Element | null)?.closest(".hobby-card");
      return card
        ? Array.from(board.querySelectorAll(".hobby-card")).indexOf(card)
        : -1;
    };
    const onMove = (event: PointerEvent) => {
      if (!scene || event.pointerType === "touch") return;
      scene.setPointer(pointAt(event));
      scene.setHover(cardAt(event));
    };
    const onLeave = () => {
      scene?.setPointer(null);
      scene?.setHover(-1);
    };
    // Touch: a tap (never the swipe that scrolls the wheel) wakes that
    // window up for a moment.
    const onTap = (event: MouseEvent) => {
      if (!scene || !matchMedia("(pointer: coarse)").matches) return;
      scene.setPointer(pointAt(event));
      scene.setHover(cardAt(event));
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(onLeave, 1600);
    };
    board.addEventListener("pointermove", onMove, { passive: true });
    board.addEventListener("pointerleave", onLeave);
    board.addEventListener("click", onTap);
    cleanups.push(() => {
      board.removeEventListener("pointermove", onMove);
      board.removeEventListener("pointerleave", onLeave);
      board.removeEventListener("click", onTap);
      window.clearTimeout(tapTimer);
    });

    const theme = new MutationObserver(() => scene?.setPalette(readPalette()));
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    cleanups.push(() => theme.disconnect());

    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
      scene?.destroy();
      scene = null;
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="off-the-clock"
      className="hobby-section"
      data-wheel={plain ? undefined : ""}
      style={{ "--count": count } as CSSProperties}
    >
      <div ref={stageRef} className="hobby-stage" data-active="0">
        <div className="hobby-intro container" data-reveal="">
          <p className="eyebrow">{data.eyebrow}</p>
          <h2 className="display-md mt-4 max-w-[14ch]">{data.heading}</h2>
        </div>
        <div
          ref={boardRef}
          className="hobby-board"
          data-live={live ? "" : undefined}
        >
          <div className="hobby-ring" aria-hidden="true">
            <span className="hobby-ring-ticks" />
            <span className="hobby-ring-glow">
              <span className="hobby-ring-ticks" />
            </span>
          </div>
          <ul className="hobby-grid">
            {data.hobbies.map((hobby, i) => {
              const Icon = ICONS[hobby.icon];
              return (
                <WheelCard
                  key={hobby.title}
                  index={i}
                  turn={turn}
                  step={step}
                  wheel={!plain}
                  hobby={hobby.icon}
                >
                  <div
                    className="hobby-window"
                    data-hobby={hobby.icon}
                    aria-hidden="true"
                  >
                    <span className="hobby-window-art">
                      <Icon className="h-8 w-8" strokeWidth={1.5} />
                    </span>
                    <canvas className="hobby-canvas" aria-hidden="true" />
                  </div>
                  <div className="mt-4 flex items-baseline justify-between gap-3 sm:mt-5">
                    <h3 className="text-[1.0625rem] font-semibold tracking-[-0.02em] sm:text-xl">
                      {hobby.title}
                    </h3>
                    <span
                      className="text-text-muted font-mono text-xs"
                      aria-hidden="true"
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <p className="text-text-secondary mt-2 text-sm leading-snug sm:text-[0.9375rem]">
                    {hobby.description}
                  </p>
                </WheelCard>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
