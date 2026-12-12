"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Blog } from "@/types";
import type { CoverScene } from "@/lib/gpu/coverScene";
import CoverCard from "@/components/blogs/CoverCard";
import { COVER_TONES, coverSeed, coverTones } from "@/lib/gpu/blogCovers";
import { hexToRgb } from "@/lib/gpu/palette";
import { hasWebGPU } from "@/lib/gpu/support";

function liteDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    matchMedia("(pointer: coarse)").matches ||
    (nav.deviceMemory ?? 8) <= 4 ||
    (nav.hardwareConcurrency ?? 8) <= 4
  );
}

/**
 * The articles index: a grid of cover cards. Cards without a cover image
 * get a live cover from `lib/gpu/coverScene` (one device for all of them),
 * booted only when the grid nears the viewport and drawn only while a card
 * is on screen. Without WebGPU each cover keeps its CSS gradient.
 */
export default function BlogIndex({ blogs }: { blogs: Blog[] }) {
  const gridRef = useRef<HTMLOListElement>(null);
  const [live, setLive] = useState(false);
  const tones = useMemo(() => coverTones(blogs.map((b) => b.id)), [blogs]);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const canvases = Array.from(
      grid.querySelectorAll<HTMLCanvasElement>("canvas.cover-canvas")
    );
    if (canvases.length === 0) return;
    const covers = canvases.map((canvas) => {
      const position = Number(canvas.dataset.cover ?? 0);
      const blog = blogs[position];
      const [a, b, c] = tones[position] ?? COVER_TONES[0]!;
      return {
        seed: blog ? coverSeed(blog.id) : 0,
        tone: [hexToRgb(a), hexToRgb(b), hexToRgb(c)] as const,
      };
    });

    let scene: CoverScene | null = null;
    let disposed = false;
    let started = false;
    let visible = false;
    const shown = canvases.map(() => true);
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
        // No usable adapter: the CSS covers stay, and TypeGPU isn't fetched.
        if (!(await hasWebGPU()) || disposed) return;
        const { createCoverScene } = await import("@/lib/gpu/coverScene");
        const created = await createCoverScene(canvases, {
          covers,
          lite: liteDevice(),
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
        });
        if (disposed) {
          created.destroy();
          return;
        }
        scene = created;
        measure();
        shown.forEach((on, i) => created.setVisible(i, on));
        sync();
        await created.firstFrame;
        if (!disposed) setLive(true);
      } catch (error) {
        // A lost device or a refused shader: the CSS covers stay.
        console.warn("[blogs] WebGPU covers unavailable:", error);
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
    intersection.observe(grid);
    cleanups.push(() => intersection.disconnect());

    // Covers scrolled off screen aren't drawn.
    const perCover = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const index = canvases.indexOf(entry.target as HTMLCanvasElement);
        if (index < 0) continue;
        shown[index] = entry.isIntersecting;
        scene?.setVisible(index, entry.isIntersecting);
      }
    });
    canvases.forEach((canvas) => perCover.observe(canvas));
    cleanups.push(() => perCover.disconnect());

    const resize = new ResizeObserver(() => measure());
    canvases.forEach((canvas) => resize.observe(canvas));
    cleanups.push(() => resize.disconnect());

    document.addEventListener("visibilitychange", sync);
    cleanups.push(() => document.removeEventListener("visibilitychange", sync));

    // The cover of the card under the pointer, and the pointer on it.
    // offsetX/Y are in the canvas' own space, so the card's tilt is undone.
    const coverOf = (event: Event) => {
      const card = (event.target as Element | null)?.closest(".cover-card");
      const canvas = card?.querySelector("canvas.cover-canvas");
      return canvas ? canvases.indexOf(canvas as HTMLCanvasElement) : -1;
    };
    const pointAt = (event: MouseEvent, index: number) =>
      index >= 0 && event.target === canvases[index]
        ? { index, x: event.offsetX, y: event.offsetY }
        : null;
    const onMove = (event: PointerEvent) => {
      if (!scene || event.pointerType === "touch") return;
      const index = coverOf(event);
      scene.setHover(index);
      scene.setPointer(pointAt(event, index));
    };
    const onLeave = () => {
      scene?.setHover(-1);
      scene?.setPointer(null);
    };
    // Touch: a tap (never the swipe that scrolls) wakes its cover briefly.
    const onTap = (event: MouseEvent) => {
      if (!scene || !matchMedia("(pointer: coarse)").matches) return;
      const index = coverOf(event);
      scene.setHover(index);
      scene.setPointer(pointAt(event, index));
      window.clearTimeout(tapTimer);
      tapTimer = window.setTimeout(onLeave, 1200);
    };
    grid.addEventListener("pointermove", onMove, { passive: true });
    grid.addEventListener("pointerleave", onLeave);
    grid.addEventListener("click", onTap);
    cleanups.push(() => {
      grid.removeEventListener("pointermove", onMove);
      grid.removeEventListener("pointerleave", onLeave);
      grid.removeEventListener("click", onTap);
      window.clearTimeout(tapTimer);
    });

    return () => {
      disposed = true;
      cleanups.forEach((cleanup) => cleanup());
      scene?.destroy();
      scene = null;
    };
  }, [blogs, tones]);

  return (
    <ol ref={gridRef} className="cover-grid" data-live={live ? "" : undefined}>
      {blogs.map((blog, i) => (
        <CoverCard key={blog.id} blog={blog} position={i} tone={tones[i]!} />
      ))}
    </ol>
  );
}
