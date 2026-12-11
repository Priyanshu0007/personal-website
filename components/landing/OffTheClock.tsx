"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Bike, Dumbbell, Gamepad2, Waves } from "lucide-react";
import { readPalette } from "@/lib/gpu/palette";
import type { HobbyRect, HobbyScene } from "@/lib/gpu/hobbyScene";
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

/**
 * "Off the clock": one card per hobby, each topped by a small living window
 * (pool, ride, pixel night, heart-rate trace) drawn by `lib/gpu/hobbyScene`
 * into one shared canvas. The GPU only starts once the section is near the
 * viewport and only draws while it is on screen. Without WebGPU each window
 * keeps its CSS art; under reduced motion it gets a single still frame.
 */
export default function OffTheClock({ data }: { data: OffTheClockData }) {
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const boardEl = boardRef.current;
    const canvasEl = canvasRef.current;
    if (!boardEl || !canvasEl || !("gpu" in navigator)) return;
    const board: HTMLDivElement = boardEl;
    const canvas: HTMLCanvasElement = canvasEl;

    let scene: HobbyScene | null = null;
    let disposed = false;
    let started = false;
    let visible = false;
    let windows: HTMLElement[] = [];
    let rects: HobbyRect[] = [];
    let tapTimer = 0;
    const cleanups: Array<() => void> = [];

    const measure = () => {
      windows = Array.from(
        board.querySelectorAll<HTMLElement>(".hobby-window")
      );
      // Relative to the board, so transforms on the board (the scroll
      // reveal) move canvas and windows together.
      const origin = board.getBoundingClientRect();
      rects = windows.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          x: r.left - origin.left,
          y: r.top - origin.top,
          width: r.width,
          height: r.height,
        };
      });
      if (!scene) return;
      scene.resize(origin.width, origin.height, window.devicePixelRatio || 1);
      scene.setRects(rects);
    };

    const sync = () => {
      if (!scene) return;
      if (visible && document.visibilityState === "visible") scene.start();
      else scene.stop();
    };

    const boot = async () => {
      started = true;
      try {
        const { createHobbyScene } = await import("@/lib/gpu/hobbyScene");
        const created = await createHobbyScene(canvas, {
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

    const resize = new ResizeObserver(() => measure());
    resize.observe(board);
    board
      .querySelectorAll(".hobby-card")
      .forEach((card) => resize.observe(card));
    cleanups.push(() => resize.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    const hit = (event: PointerEvent) => {
      const origin = board.getBoundingClientRect();
      const x = event.clientX - origin.left;
      const y = event.clientY - origin.top;
      const index = rects.findIndex(
        (r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height
      );
      const r = rects[index];
      return r
        ? { index, u: (x - r.x) / r.width, v: (y - r.y) / r.height }
        : null;
    };
    const cardAt = (event: PointerEvent) => {
      const card = (event.target as Element | null)?.closest(".hobby-card");
      return card
        ? Array.from(board.querySelectorAll(".hobby-card")).indexOf(card)
        : -1;
    };
    const onMove = (event: PointerEvent) => {
      if (!scene || event.pointerType === "touch") return;
      scene.setPointer(hit(event));
      scene.setHover(cardAt(event));
    };
    const onLeave = () => {
      scene?.setPointer(null);
      scene?.setHover(-1);
    };
    // Touch: a tap wakes that window up for a moment.
    const onDown = (event: PointerEvent) => {
      if (!scene || event.pointerType !== "touch") return;
      scene.setPointer(hit(event));
      scene.setHover(cardAt(event));
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(onLeave, 1600);
    };
    board.addEventListener("pointermove", onMove, { passive: true });
    board.addEventListener("pointerleave", onLeave);
    board.addEventListener("pointerdown", onDown, { passive: true });
    cleanups.push(() => {
      board.removeEventListener("pointermove", onMove);
      board.removeEventListener("pointerleave", onLeave);
      board.removeEventListener("pointerdown", onDown);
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
    <section id="off-the-clock" className="section">
      <div className="container">
        <div data-reveal="">
          <p className="eyebrow">{data.eyebrow}</p>
          <h2 className="display-md mt-4 max-w-[14ch]">{data.heading}</h2>
        </div>
        <div
          ref={boardRef}
          className="hobby-board mt-12"
          data-live={live ? "" : undefined}
          data-reveal=""
        >
          <ul className="hobby-grid">
            {data.hobbies.map((hobby, i) => {
              const Icon = ICONS[hobby.icon];
              return (
                <li
                  key={hobby.title}
                  className="hobby-card"
                  style={{ "--hobby-i": i } as CSSProperties}
                >
                  <div
                    className="hobby-window"
                    data-hobby={hobby.icon}
                    aria-hidden="true"
                  >
                    <span className="hobby-window-art">
                      <Icon className="h-8 w-8" strokeWidth={1.5} />
                    </span>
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
                </li>
              );
            })}
          </ul>
          <canvas ref={canvasRef} className="hobby-canvas" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
