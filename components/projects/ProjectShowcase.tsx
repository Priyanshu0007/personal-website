"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image, { getImageProps } from "next/image";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { useMotionValueEvent, useScroll, useVelocity } from "framer-motion";
import type { Project } from "@/types";
import type { ProjectScene } from "@/lib/gpu/projectScene";
import { MAX_SHOTS } from "@/lib/gpu/projectWall";
import { cssColorToRgb, readPalette } from "@/lib/gpu/palette";
import { hasWebGPU } from "@/lib/gpu/support";
import { CardsKeyContext } from "@/components/projects/ProjectGrid";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { trackUserAction, AnalyticsEvents } from "@/lib/analytics";
import { CATEGORY_LABELS } from "@/utils/projects";

interface ProjectShowcaseProps {
  /** Every visible project, in a stable order: the wall's tiles. */
  all: Project[];
  /** The filters and the card grid. */
  children: ReactNode;
}

function liteDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    matchMedia("(pointer: coarse)").matches ||
    (nav.deviceMemory ?? 8) <= 4 ||
    (nav.hardwareConcurrency ?? 8) <= 4
  );
}

/** A same-origin, resized URL for a screenshot (the image optimizer's). */
function shotUrl(src: string): string | null {
  if (!src) return null;
  try {
    return getImageProps({ src, alt: "", width: 540, height: 338 }).props.src;
  } catch {
    return null;
  }
}

/** Scroll speed (px/s) under which the page counts as still. */
const SCROLL_STILL = 30;
/** How long after the last scroll movement hovers come back, ms. */
const SCROLL_SETTLE = 180;
/** A press that moves less than this (px) is a click, not a drag. */
const CLICK_SLOP = 6;

/**
 * The projects index around its WebGPU scene (`lib/gpu/projectScene`): a
 * full-bleed wall of every project's screenshot above the filters, and a
 * live canvas over each card's screenshot. One device serves both. It boots
 * only near the viewport after `hasWebGPU()`; without WebGPU the wall is a
 * CSS marquee and the cards keep their images. Reduced motion gets still
 * frames.
 */
export default function ProjectShowcase({
  all,
  children,
}: ProjectShowcaseProps) {
  /** Changes whenever the cards below change (filters, sort). */
  const [cardsKey, setCardsKey] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const wallRef = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ProjectScene | null>(null);
  const [live, setLive] = useState(false);
  const [paused, setPaused] = useState(false);
  const reduced = usePrefersReducedMotion();
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);
  const shots = all.slice(0, MAX_SHOTS);
  const shotsKey = shots.map((p) => `${p.id}:${p.thumbnail}`).join("|");

  // The page's scroll speed whips the wall (never the cards). While the page
  // moves, nothing under a resting pointer lights up: cards sliding under
  // it used to lift and drop one after another, which read as shaking.
  const { scrollY } = useScroll();
  const velocity = useVelocity(scrollY);
  const settleTimer = useRef(0);
  useMotionValueEvent(velocity, "change", (v) => {
    scene?.setScrollVelocity(v);
    if (Math.abs(v) < SCROLL_STILL) return;
    const host = rootRef.current;
    if (host && !("scrolling" in host.dataset)) {
      host.dataset.scrolling = "";
      scene?.setScrolling(true);
      scene?.setCardPointer(null);
    }
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      if (host) delete host.dataset.scrolling;
      scene?.setScrolling(false);
    }, SCROLL_SETTLE);
  });
  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  // Boot the scene once the section nears the viewport.
  useEffect(() => {
    const host = rootRef.current;
    const wall = wallRef.current;
    if (!host || !wall || shots.length === 0) return;
    let created: ProjectScene | null = null;
    let disposed = false;
    let started = false;
    let onScreen = false;
    const cleanups: Array<() => void> = [];

    const sync = () => {
      if (!created) return;
      if (onScreen && document.visibilityState === "visible") created.start();
      else created.stop();
    };

    const boot = async () => {
      started = true;
      try {
        // No usable adapter: the CSS wall and the images stay.
        if (!(await hasWebGPU()) || disposed) return;
        const { createProjectScene } = await import("@/lib/gpu/projectScene");
        const next = await createProjectScene(wall, {
          shots: shots.map((p) => ({
            url: shotUrl(p.thumbnail),
            title: p.title,
            label: CATEGORY_LABELS[p.category],
          })),
          palette: readPalette(),
          lite: liteDevice(),
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
          font: getComputedStyle(document.body).fontFamily,
        });
        if (disposed) {
          next.destroy();
          return;
        }
        created = next;
        next.resize(window.devicePixelRatio || 1);
        setScene(next);
        sync();
        await next.ready;
        if (!disposed) setLive(true);
      } catch (error) {
        // A lost device or a refused shader: the CSS wall and images stay.
        console.warn("[projects] WebGPU scene unavailable:", error);
      }
    };

    const near = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry?.isIntersecting ?? false;
        if (onScreen && !started) void boot();
        sync();
      },
      { rootMargin: "300px 0px" }
    );
    near.observe(host);
    cleanups.push(() => near.disconnect());

    const wallSeen = new IntersectionObserver(([entry]) => {
      created?.setWallVisible(entry?.isIntersecting ?? false);
    });
    wallSeen.observe(wall);
    cleanups.push(() => wallSeen.disconnect());

    const resize = new ResizeObserver(() =>
      created?.resize(window.devicePixelRatio || 1)
    );
    resize.observe(wall);
    cleanups.push(() => resize.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    // The theme toggle swaps the tokens the scene reads.
    const theme = new MutationObserver(() =>
      created?.setPalette(readPalette())
    );
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    cleanups.push(() => theme.disconnect());

    // The wall: the tile under a mouse lifts, a click on it opens that
    // project, and a drag grabs and flings the wall. Vertical swipes still
    // scroll the page (`touch-action: pan-y`).
    let dragging: {
      id: number;
      x: number;
      t: number;
      v: number;
      startX: number;
      startY: number;
      moved: boolean;
    } | null = null;
    const toNdc = (event: PointerEvent) => {
      const rect = wall.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((event.clientY - rect.top) / rect.height) * 2,
      };
    };
    const onDown = (event: PointerEvent) => {
      if (!created || (event.pointerType === "mouse" && event.button !== 0)) {
        return;
      }
      dragging = {
        id: event.pointerId,
        x: event.clientX,
        t: event.timeStamp,
        v: 0,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
      };
      wall.setPointerCapture?.(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (!created) return;
      if (event.pointerType === "mouse") {
        const point = toNdc(event);
        created.setWallPointer(point);
        const over = !dragging && created.tileAt(point) >= 0;
        if (over !== "overTile" in wall.dataset) {
          if (over) wall.dataset.overTile = "";
          else delete wall.dataset.overTile;
        }
      }
      if (!dragging || dragging.id !== event.pointerId) return;
      if (!dragging.moved) {
        const far = Math.hypot(
          event.clientX - dragging.startX,
          event.clientY - dragging.startY
        );
        if (far < CLICK_SLOP) return;
        dragging.moved = true;
        wall.dataset.grabbing = "";
      }
      const dx = event.clientX - dragging.x;
      const dt = Math.max(event.timeStamp - dragging.t, 1) / 1000;
      dragging.v = dragging.v * 0.6 + (dx / dt) * 0.4;
      dragging.x = event.clientX;
      dragging.t = event.timeStamp;
      created.dragWall(dx);
    };
    const onUp = (event: PointerEvent) => {
      if (!dragging || dragging.id !== event.pointerId) return;
      const press = dragging;
      dragging = null;
      delete wall.dataset.grabbing;
      if (press.moved) {
        // A pause before letting go means no fling.
        const idle = event.timeStamp - press.t > 120;
        created?.releaseWall(idle ? 0 : press.v);
        return;
      }
      // A click: open the project on the tile under it.
      if (event.type !== "pointerup" || !created) return;
      const project = shots[created.tileAt(toNdc(event))];
      if (!project) return;
      trackUserAction(AnalyticsEvents.PROJECT_VIEW, {
        project_slug: project.slug,
        project_name: project.title,
      });
      routerRef.current.push(`/projects/${project.slug}`);
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      created?.setWallPointer(null);
      delete wall.dataset.overTile;
    };
    wall.addEventListener("pointerdown", onDown);
    wall.addEventListener("pointermove", onMove, { passive: true });
    wall.addEventListener("pointerup", onUp);
    wall.addEventListener("pointercancel", onUp);
    wall.addEventListener("pointerleave", onLeave);
    cleanups.push(() => {
      wall.removeEventListener("pointerdown", onDown);
      wall.removeEventListener("pointermove", onMove);
      wall.removeEventListener("pointerup", onUp);
      wall.removeEventListener("pointercancel", onUp);
      wall.removeEventListener("pointerleave", onLeave);
    });

    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
      created?.destroy();
      setScene(null);
      setLive(false);
    };
    // `shotsKey` stands for `shots`: a new list of screenshots reboots.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotsKey]);

  useEffect(() => {
    scene?.setPaused(paused);
  }, [scene, paused]);

  // Cards on the page when the scene arrives keep their picture; cards a
  // filter change brings in later develop out of the mosaic.
  const handedOff = useRef<ProjectScene | null>(null);

  // Hand the cards' canvases to the scene (again after every filter change).
  useEffect(() => {
    const host = rootRef.current;
    if (!scene || !host) return;
    const canvases = Array.from(
      host.querySelectorAll<HTMLCanvasElement>("canvas.shot-canvas")
    );
    const fallback = readPalette().world;
    const first = handedOff.current !== scene;
    handedOff.current = scene;
    scene.setCards(
      canvases.map((canvas) => {
        const stage = canvas.closest(".shot-stage");
        return {
          canvas,
          layer: Number(canvas.dataset.layer ?? 0),
          tone:
            (stage && cssColorToRgb(getComputedStyle(stage).backgroundColor)) ||
            fallback,
          revealed: first,
        };
      })
    );
    scene.resize(window.devicePixelRatio || 1);

    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        scene.setCardVisible(
          entry.target as HTMLCanvasElement,
          entry.isIntersecting
        );
      }
    });
    canvases.forEach((canvas) => seen.observe(canvas));
    const resize = new ResizeObserver(() =>
      scene.resize(window.devicePixelRatio || 1)
    );
    canvases.forEach((canvas) => resize.observe(canvas));

    // The lens follows a mouse over a screenshot. offsetX/Y are in the
    // canvas' own space, so the frame's tilt is undone.
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const target = event.target;
      if (target instanceof HTMLCanvasElement && canvases.includes(target)) {
        scene.setCardPointer(target, { x: event.offsetX, y: event.offsetY });
      } else {
        scene.setCardPointer(null);
      }
    };
    const onLeave = () => scene.setCardPointer(null);
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    return () => {
      seen.disconnect();
      resize.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, [scene, cardsKey]);

  return (
    <div ref={rootRef} data-live={live ? "" : undefined}>
      {shots.length > 0 && (
        <section
          className="wall"
          aria-label="Every project, on one wall"
          data-paused={paused ? "" : undefined}
        >
          <div className="wall-stage">
            <div className="wall-art" aria-hidden="true">
              <WallStill projects={shots} still={reduced} />
              <canvas ref={wallRef} className="wall-canvas" />
            </div>
            {!reduced && (
              <div className="wall-controls container">
                <button
                  type="button"
                  className="wall-pause"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? "Play the wall" : "Pause the wall"}
                >
                  {paused ? (
                    <Play aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Pause aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </div>
            )}
          </div>
        </section>
      )}
      <CardsKeyContext.Provider value={setCardsKey}>
        {children}
      </CardsKeyContext.Provider>
    </div>
  );
}

/**
 * The wall without WebGPU (and until the scene is ready): two rows of
 * framed screenshots sliding opposite ways in perspective. Reduced motion
 * holds them still.
 */
function WallStill({
  projects,
  still,
}: {
  projects: Project[];
  still: boolean;
}) {
  // Enough tiles that one copy spans a wide screen; the copy loops it.
  const repeat = Math.max(1, Math.ceil(8 / projects.length));
  const row = Array.from({ length: repeat }, () => projects).flat();
  return (
    <div className="wall-still" data-still={still ? "" : undefined}>
      {[0, 1].map((line) => (
        <div
          key={line}
          className="wall-row"
          data-reverse={line ? "" : undefined}
        >
          {[...row, ...row].map((project, i) => (
            <span key={`${project.id}-${i}`} className="wall-tile">
              {project.thumbnail ? (
                <Image
                  src={project.thumbnail}
                  alt=""
                  fill
                  sizes="280px"
                  className="object-cover object-top"
                  loading="lazy"
                />
              ) : (
                <span className="wall-tile-name">{project.title}</span>
              )}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
