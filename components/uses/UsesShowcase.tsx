"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  Code2,
  Dumbbell,
  Gamepad2,
  PenTool,
  Sparkles,
  Toolbox,
  type LucideIcon,
} from "lucide-react";
import type { UsesIcon, UsesSection } from "@/types";
import type { UsesScene } from "@/lib/gpu/usesScene";
import { readPalette } from "@/lib/gpu/palette";
import { hasWebGPU } from "@/lib/gpu/support";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { getLenis } from "@/components/layout/SmoothScroll";

export const USES_ICONS: Record<UsesIcon, LucideIcon> = {
  code: Code2,
  sparkles: Sparkles,
  pen: PenTool,
  gamepad: Gamepad2,
  dumbbell: Dumbbell,
};

/** The board's first shape, before any shelf: the whole toolbox. */
export const INDEX_ICON = Toolbox;
/** How long the board holds a shape while it plays on its own. */
export const IDLE_STEP_MS = 4200;

function liteDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    matchMedia("(pointer: coarse)").matches ||
    (nav.deviceMemory ?? 8) <= 4 ||
    (nav.hardwareConcurrency ?? 8) <= 4
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * /uses: a sticky stage beside the shelves. The stage is a pegboard in the
 * Glacier world (`lib/gpu/usesScene`): clay pegs rise to draw a toolbox,
 * then the icon of the shelf being read. Before any shelf is in
 * view it plays through every shape on its own. The pointer lifts the pegs
 * near it and a tap sends a small ripple.
 *
 * Boots near the viewport after `hasWebGPU()`; without WebGPU the stage
 * shows the same shapes as CSS pictures. Reduced motion: still frames.
 */
export default function UsesShowcase({
  sections,
}: {
  sections: UsesSection[];
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shelvesRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<UsesScene | null>(null);
  const [live, setLive] = useState(false);
  /** The shelf being read (the last one in the band), or null above them. */
  const [focused, setFocused] = useState<number | null>(null);
  /** The shape the stage plays on its own while no shelf is focused. */
  const [idle, setIdle] = useState(0);
  const [stageShown, setStageShown] = useState(false);
  const [playing, setPlaying] = useState(false);
  const reduced = usePrefersReducedMotion();

  const shapeCount = sections.length + 1;
  const shape = focused !== null ? focused + 1 : idle;
  const shelf = shape > 0 ? sections[shape - 1] : undefined;
  const shapeRef = useRef(shape);

  // The shelf crossing a band near the top of the viewport is the one read.
  useEffect(() => {
    const shelves = shelvesRef.current;
    if (!shelves) return;
    const nodes = Array.from(
      shelves.querySelectorAll<HTMLElement>("[data-shelf]")
    );
    const inBand = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const index = Number((entry.target as HTMLElement).dataset.shelf);
          if (entry.isIntersecting) inBand.add(index);
          else inBand.delete(index);
        }
        if (inBand.size > 0) {
          setFocused(Math.min(...inBand));
          return;
        }
        // Between shelves the last one holds; only above the first shelf
        // does the stage go back to playing on its own.
        const first = nodes[0];
        if (first && first.getBoundingClientRect().top > innerHeight * 0.4) {
          setFocused(null);
        }
      },
      { rootMargin: "-38% 0px -58% 0px" }
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  // With no shelf in focus the stage plays through its shapes on its own,
  // while it is on screen and nobody is playing with it.
  useEffect(() => {
    if (focused !== null || reduced || !stageShown || playing) return;
    const timer = window.setInterval(
      () => setIdle((value) => (value + 1) % shapeCount),
      IDLE_STEP_MS
    );
    return () => window.clearInterval(timer);
  }, [focused, reduced, stageShown, playing, shapeCount]);

  useEffect(() => {
    shapeRef.current = shape;
    sceneRef.current?.morph(shape);
  }, [shape]);

  // The scene: booted once the stage nears the viewport.
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    let scene: UsesScene | null = null;
    let disposed = false;
    let started = false;
    let visible = false;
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
        // No usable adapter: the CSS pictures stay, TypeGPU isn't fetched.
        if (!(await hasWebGPU()) || disposed) return;
        const [{ createUsesScene }, shapes] = await Promise.all([
          import("@/lib/gpu/usesScene"),
          import("@/lib/gpu/usesShapes"),
        ]);
        // Every shape, toolbox first, from the stage's own hidden icons.
        const icons = Array.from(
          stage.querySelectorAll<SVGSVGElement>("[data-shape] svg")
        );
        const masks: Uint8ClampedArray[] = [];
        for (const icon of icons) masks.push(await shapes.rasterSvg(icon));
        if (disposed) return;

        const created = await createUsesScene(canvas, {
          masks,
          maskSize: shapes.SHAPE_RASTER,
          palette: readPalette(),
          lite: liteDevice(),
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
        });
        if (disposed) {
          created.destroy();
          return;
        }
        scene = created;
        sceneRef.current = created;
        created.morph(shapeRef.current);
        measure();
        sync();
        await created.firstFrame;
        if (!disposed) setLive(true);
      } catch (error) {
        // A lost device or a refused shader: the CSS pictures stay.
        console.warn("[uses] WebGPU stage unavailable:", error);
      }
    };

    const intersection = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? false;
        setStageShown(visible);
        if (visible && !started) void boot();
        sync();
      },
      { rootMargin: "200px 0px" }
    );
    intersection.observe(stage);
    cleanups.push(() => intersection.disconnect());

    const resize = new ResizeObserver(() => measure());
    resize.observe(canvas);
    cleanups.push(() => resize.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    const theme = new MutationObserver(() => scene?.setPalette(readPalette()));
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    cleanups.push(() => theme.disconnect());

    // The canvas fills the stage, which is never transformed.
    const pointOf = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      // Over the tag, the title or the dial the board keeps still.
      const overHud = Array.from(
        stage.querySelectorAll(".uses-hud-foot, .uses-hud-tag")
      ).some((part) => {
        const box = part.getBoundingClientRect();
        return (
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom
        );
      });
      scene?.setPointer(overHud ? null : pointOf(event));
    };
    const onEnter = (event: PointerEvent) => {
      if (event.pointerType !== "touch") setPlaying(true);
    };
    const onLeave = () => {
      scene?.setPointer(null);
      setPlaying(false);
    };
    // A click (a tap on touch, never the swipe that scrolls) sends a ripple.
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest("button")) return;
      const point = pointOf(event);
      scene?.tap(point.x, point.y);
    };
    stage.addEventListener("pointermove", onMove, { passive: true });
    stage.addEventListener("pointerenter", onEnter);
    stage.addEventListener("pointerleave", onLeave);
    stage.addEventListener("click", onClick);
    cleanups.push(() => {
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerenter", onEnter);
      stage.removeEventListener("pointerleave", onLeave);
      stage.removeEventListener("click", onClick);
    });

    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
      scene?.destroy();
      scene = null;
      sceneRef.current = null;
    };
  }, []);

  const jumpTo = (index: number) => {
    const section = sections[index];
    const target = section && document.getElementById(`shelf-${section.id}`);
    if (!target) return;
    // Land the shelf below the stage when it's the strip above the shelves
    // (phones), below the nav otherwise. A number, not the element: Lenis
    // would subtract the shelf's scroll-margin on top of this gap.
    const wrap = stageRef.current?.parentElement;
    const stacked = !matchMedia("(min-width: 768px)").matches;
    const gap =
      stacked && wrap
        ? (parseFloat(getComputedStyle(wrap).top) || 0) + wrap.offsetHeight + 16
        : 110;
    const y = Math.max(
      0,
      target.getBoundingClientRect().top + window.scrollY - gap
    );
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y);
    else window.scrollTo({ top: y, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <div className="uses-layout container">
      <div className="uses-stage-wrap">
        <div
          ref={stageRef}
          className="uses-stage"
          data-live={live ? "" : undefined}
        >
          <canvas ref={canvasRef} className="uses-canvas" aria-hidden="true" />

          {/* Without WebGPU (and until it draws): the shapes as pictures. */}
          <div className="uses-still" aria-hidden="true">
            <span
              className="uses-still-shape"
              data-shape={0}
              data-on={shape === 0 ? "" : undefined}
            >
              <INDEX_ICON strokeWidth={2} />
            </span>
            {sections.map((section, i) => {
              const Icon = USES_ICONS[section.icon];
              return (
                <span
                  key={section.id}
                  className="uses-still-shape"
                  data-shape={i + 1}
                  data-on={shape === i + 1 ? "" : undefined}
                >
                  <Icon strokeWidth={2} />
                </span>
              );
            })}
          </div>

          <div className="uses-hud">
            <p className="uses-hud-tag">
              <span className="uses-live-dot" aria-hidden="true" />
              {shape === 0
                ? "Index"
                : `Shelf ${pad(shape)} / ${pad(sections.length)}`}
            </p>

            <div className="uses-hud-foot">
              <p key={shape} className="uses-hud-title" aria-live="polite">
                {shelf ? shelf.title : "Everything I reach for"}
              </p>
              <p className="uses-hud-hint">
                {shelf
                  ? `${shelf.items.length} picks`
                  : `${sections.length} shelves`}
              </p>
              <nav aria-label="Shelves" className="uses-dial">
                {sections.map((section, i) => (
                  <button
                    key={section.id}
                    type="button"
                    className="uses-dial-step"
                    aria-label={`Jump to ${section.title}`}
                    aria-current={shape === i + 1 ? "true" : undefined}
                    onClick={() => jumpTo(i)}
                  >
                    <span aria-hidden="true">{pad(i + 1)}</span>
                  </button>
                ))}
              </nav>
            </div>
          </div>
        </div>
      </div>

      <div ref={shelvesRef} className="uses-shelves">
        {sections.map((section, i) => {
          const Icon = USES_ICONS[section.icon];
          return (
            <section
              key={section.id}
              id={`shelf-${section.id}`}
              data-shelf={i}
              data-focus={focused === i ? "" : undefined}
              aria-labelledby={`uses-${section.id}`}
              className="uses-shelf"
            >
              <header className="uses-shelf-head">
                <span
                  role="img"
                  aria-label={`${section.title} icon`}
                  className="uses-chip"
                >
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 id={`uses-${section.id}`} className="uses-shelf-title">
                    {section.title}
                  </h2>
                  <p className="uses-shelf-meta">
                    Shelf {pad(i + 1)} · {section.items.length} picks
                  </p>
                </div>
              </header>

              <ul className="uses-items">
                {section.items.map((item, j) => (
                  <li
                    key={item.name}
                    className="uses-item"
                    data-reveal=""
                    style={{ "--reveal-i": j % 3 } as CSSProperties}
                  >
                    <span className="uses-item-index" aria-hidden="true">
                      {pad(j + 1)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="uses-item-name">{item.name}</h3>
                      <p className="uses-item-text">{item.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
