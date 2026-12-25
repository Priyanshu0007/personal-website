"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { branchPath, type MergeGraph as Graph } from "@/lib/gpu/mergeLayout";
import { hexToRgb, readPalette } from "@/lib/gpu/palette";
import { hasWebGPU } from "@/lib/gpu/support";
import type { MergePalette, MergeScene } from "@/lib/gpu/mergeScene";

/** What the section can ask of the graph (from its list of merges). */
export interface MergeGraphHandle {
  /** Put a lane, or one pull request in it, in focus; -1 clears. */
  focus(lane: number, branch: number): void;
}

interface MergeGraphProps {
  graph: Graph;
  login: string;
  /** ISO date the numbers were read. */
  asOf: string;
  hint: string;
  ref?: Ref<MergeGraphHandle>;
}

/** The SVG still's box; it stretches to the plot (strokes don't scale). */
const VIEW_W = 1000;
const VIEW_H = 400;

const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const dayMonth = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

function scenePalette(): MergePalette {
  const ink = getComputedStyle(document.documentElement).getPropertyValue(
    "--color-ink-panel"
  );
  return { ...readPalette(), ink: hexToRgb(ink || "#0b0e2a") };
}

function weakDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    (nav.deviceMemory ?? 8) <= 4 ||
    (nav.hardwareConcurrency ?? 8) <= 4 ||
    matchMedia("(pointer: coarse)").matches
  );
}

/**
 * The open-source merge graph: a trunk per repository, the owner's line
 * along the bottom and a curve per merged pull request (layout in
 * `lib/gpu/mergeLayout`). With WebGPU, `lib/gpu/mergeScene` draws it live
 * and replays the merges in order once it comes into view; without it,
 * and under reduced motion, the same layout renders as an SVG still. The
 * repository labels are real links either way.
 */
export default function MergeGraph({
  graph,
  login,
  asOf,
  hint,
  ref,
}: MergeGraphProps) {
  const panelRef = useRef<HTMLElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<MergeScene | null>(null);
  const [live, setLive] = useState(false);
  const reduce = usePrefersReducedMotion();

  /** Dims everything outside the focus, in the DOM (labels and the still). */
  const markFocus = (lane: number, branch: number) => {
    const board = boardRef.current;
    if (!board) return;
    board.toggleAttribute("data-focus", lane >= 0);
    board
      .querySelectorAll<HTMLElement | SVGElement>("[data-lane]")
      .forEach((el) => {
        const own = Number(el.dataset.lane);
        const ownBranch = el.dataset.branch ? Number(el.dataset.branch) : -1;
        const lit =
          lane >= 0 &&
          own === lane &&
          (branch < 0 || ownBranch < 0 || ownBranch === branch);
        el.toggleAttribute("data-lit", lit);
      });
  };

  const focus = (lane: number, branch: number) => {
    sceneRef.current?.setFocus(lane, branch);
    markFocus(lane, branch);
  };

  useImperativeHandle(ref, () => ({ focus }));

  // The "live" dot pulses only on screen, with or without WebGPU.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const seen = new IntersectionObserver(([entry]) => {
      panel.toggleAttribute("data-idle", !(entry?.isIntersecting ?? true));
    });
    seen.observe(panel);
    return () => seen.disconnect();
  }, []);

  // Boot the live scene once the graph nears the viewport.
  useEffect(() => {
    const plot = plotRef.current;
    const canvas = canvasRef.current;
    const board = boardRef.current;
    if (!plot || !canvas || !board || reduce || !("gpu" in navigator)) return;

    let scene: MergeScene | null = null;
    let disposed = false;
    let started = false;
    let visible = false;
    let inView = false;
    const cleanups: Array<() => void> = [];
    const counts = Array.from(
      board.querySelectorAll<HTMLElement>("[data-count]")
    );

    const sync = () => {
      if (!scene) return;
      if (visible && document.visibilityState === "visible") scene.start();
      else scene.stop();
    };

    const boot = async () => {
      started = true;
      try {
        // No usable adapter: the still stays, and TypeGPU isn't fetched.
        if (!(await hasWebGPU()) || disposed) return;
        const { createMergeScene } = await import("@/lib/gpu/mergeScene");
        const created = await createMergeScene(canvas, {
          graph,
          palette: scenePalette(),
          lite: weakDevice(),
        });
        if (disposed) {
          created.destroy();
          return;
        }
        scene = created;
        sceneRef.current = created;
        created.onCounts((passed, done) => {
          graph.lanes.forEach((lane, i) => {
            const el = counts[i];
            if (!el) return;
            const next = String(done ? lane.merged : (passed[i] ?? 0));
            if (el.textContent === next) return;
            const grew = Number(next) > Number(el.textContent);
            el.textContent = next;
            if (grew && typeof el.animate === "function") {
              el.animate(
                [
                  { transform: "scale(1.5)", color: "var(--color-signal)" },
                  { transform: "scale(1)" },
                ],
                { duration: 650, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
              );
            }
          });
        });
        created.resize(window.devicePixelRatio || 1);
        if (inView) created.play();
        sync();
        await created.firstFrame;
        if (!disposed) setLive(true);
      } catch (error) {
        // No adapter, a lost device or a refused shader: the still stays.
        console.warn("[open source] WebGPU graph unavailable:", error);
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
    intersection.observe(plot);
    cleanups.push(() => intersection.disconnect());

    // The replay starts once a good part of the graph is on screen, and
    // runs at its own pace from there (not with the scroll).
    const showing = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        inView = true;
        scene?.play();
        showing.disconnect();
      },
      { threshold: 0.4 }
    );
    showing.observe(plot);
    cleanups.push(() => showing.disconnect());

    const resize = new ResizeObserver(() =>
      scene?.resize(window.devicePixelRatio || 1)
    );
    resize.observe(plot);
    cleanups.push(() => resize.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    const theme = new MutationObserver(() => scene?.setPalette(scenePalette()));
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    cleanups.push(() => theme.disconnect());

    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
      scene?.destroy();
      sceneRef.current = null;
      scene = null;
      // The labels go back to the real totals.
      graph.lanes.forEach((lane, i) => {
        const el = counts[i];
        if (el) el.textContent = String(lane.merged);
      });
      setLive(false);
    };
  }, [graph, reduce]);

  // Pointer: a spotlight, and the lane under it comes into focus.
  useEffect(() => {
    const board = boardRef.current;
    const plot = plotRef.current;
    if (!board || !plot) return;
    let tapTimer = 0;

    const laneNear = (y: number) => {
      let best = -1;
      let bestD = 0.09;
      graph.lanes.forEach((lane, i) => {
        const dist = Math.abs(lane.y - y);
        if (dist < bestD) {
          best = i;
          bestD = dist;
        }
      });
      return best;
    };
    const laneOf = (event: Event) => {
      const label = (event.target as Element | null)?.closest<HTMLElement>(
        "li[data-lane]"
      );
      return label ? Number(label.dataset.lane) : null;
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const fromLabel = laneOf(event);
      if (fromLabel !== null) {
        sceneRef.current?.setPointer(null);
        focus(fromLabel, -1);
        return;
      }
      const rect = plot.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
        sceneRef.current?.setPointer(null);
        focus(-1, -1);
        return;
      }
      sceneRef.current?.setPointer({ x, y });
      focus(laneNear(y / rect.height), -1);
    };
    const onLeave = () => {
      sceneRef.current?.setPointer(null);
      focus(-1, -1);
    };
    // Touch: a tap on the plot (never the swipe that scrolls) lights the
    // lane under it for a moment.
    const onTap = (event: MouseEvent) => {
      if (!matchMedia("(pointer: coarse)").matches) return;
      if (laneOf(event) !== null) return;
      const rect = plot.getBoundingClientRect();
      focus(laneNear((event.clientY - rect.top) / rect.height), -1);
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(onLeave, 1800);
    };

    board.addEventListener("pointermove", onMove, { passive: true });
    board.addEventListener("pointerleave", onLeave);
    board.addEventListener("click", onTap);
    return () => {
      board.removeEventListener("pointermove", onMove);
      board.removeEventListener("pointerleave", onLeave);
      board.removeEventListener("click", onTap);
      window.clearTimeout(tapTimer);
    };
    // focus only touches refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph]);

  const youY = graph.youY * VIEW_H;

  return (
    <figure
      ref={panelRef}
      className="merge-panel"
      aria-labelledby="merge-graph-title"
    >
      <div className="merge-head">
        <h3 id="merge-graph-title" className="eyebrow">
          Merged into
        </h3>
        <p className="merge-live">
          <span className="merge-live-dot" aria-hidden="true" />
          Live from GitHub · {dayMonth(asOf)}
        </p>
      </div>

      <div ref={boardRef} className="merge-board">
        <div
          ref={plotRef}
          className="merge-plot"
          data-live={live ? "" : undefined}
        >
          <svg
            className="merge-still"
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            {graph.lanes.map((lane, i) => (
              <line
                key={lane.repo}
                className="merge-trunk"
                data-lane={i}
                x1="0"
                x2={VIEW_W}
                y1={lane.y * VIEW_H}
                y2={lane.y * VIEW_H}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <line
              className="merge-you-line"
              x1="0"
              x2={VIEW_W}
              y1={youY}
              y2={youY}
              vectorEffect="non-scaling-stroke"
            />
            {graph.branches.map((branch, i) => (
              <path
                key={`${branch.repo}-${branch.mergedAt}-${i}`}
                className="merge-branch"
                data-lane={branch.lane}
                data-branch={i}
                d={branchPath(graph, branch, VIEW_W, VIEW_H)}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {graph.branches.map((branch, i) => (
            <span
              key={`${branch.repo}-${branch.mergedAt}-${i}`}
              aria-hidden="true"
              className="merge-node"
              data-lane={branch.lane}
              data-branch={i}
              style={
                {
                  left: `${branch.x1 * 100}%`,
                  top: `${(graph.lanes[branch.lane]?.y ?? 0) * 100}%`,
                } as CSSProperties
              }
            />
          ))}
          <canvas ref={canvasRef} className="merge-canvas" aria-hidden="true" />
          <span
            className="merge-you"
            aria-hidden="true"
            style={{ top: `${graph.youY * 100}%` }}
          >
            @{login}
          </span>
        </div>

        <ul className="merge-lanes">
          {graph.lanes.map((lane, i) => (
            <li
              key={lane.repo}
              data-lane={i}
              style={{ top: `${lane.y * 100}%` }}
            >
              <a
                href={`https://github.com/${lane.repo}`}
                target="_blank"
                rel="noopener noreferrer"
                className="merge-lane"
              >
                <span className="min-w-0 truncate">
                  <span className="merge-lane-owner">{lane.owner}/</span>
                  <span className="merge-lane-name">{lane.name}</span>
                </span>
                <span className="merge-lane-count">
                  <span data-count="">{lane.merged}</span>
                  <span className="sr-only"> merged</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="merge-axis" aria-hidden="true">
        <span>{monthYear(graph.from)}</span>
        <span>Today</span>
      </div>
      <figcaption className="merge-hint">{hint}</figcaption>
    </figure>
  );
}
