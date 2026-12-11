"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import BlockMark from "@/components/ui/BlockMark";
import {
  NARROW,
  TONES,
  WIDE,
  shapePath,
  type MosaicLayout,
} from "@/lib/gpu/mosaicLayout";
import type { MosaicField, Palette, Rgba } from "@/lib/gpu/mosaicField";
import { markHeroReady, whenIntroDone } from "@/lib/intro";

const WIDE_QUERY = "(min-width: 768px)";

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const getWide = () => window.matchMedia(WIDE_QUERY).matches;
/** Unknown on the server: the field waits for the client to decide. */
const getWideOnServer = () => null;

/** Reads a CSS colour token as RGBA floats for the shader. */
function readColor(name: string): Rgba {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  const [r = 0, g = 0, b = 0] = value.match(/[\d.]+/g)?.map(Number) ?? [];
  return [r / 255, g / 255, b / 255, 1];
}

function readPalette(): Palette {
  return Object.fromEntries(
    TONES.map((tone) => [tone, readColor(`--color-${tone}`)])
  ) as Palette;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function MosaicStill({
  layout,
  className,
}: {
  layout: MosaicLayout;
  className: string;
}) {
  return (
    <svg
      className={`mosaic-still ${className}`}
      viewBox={`0 0 ${layout.cols} ${layout.rows}`}
      preserveAspectRatio="none"
    >
      {layout.tiles.map((tile, i) => {
        const d = shapePath(tile.shape);
        if (!d) return null;
        const x = i % layout.cols;
        const y = Math.floor(i / layout.cols);
        return (
          <path
            key={i}
            d={d}
            className={`mosaic-${tile.tone}`}
            transform={`translate(${x} ${y}) rotate(${tile.rot * 90} .5 .5)`}
          />
        );
      })}
    </svg>
  );
}

/**
 * The hero's tile band. The SVG mosaic is the server-rendered, no-WebGPU and
 * reduced-motion picture; with WebGPU a TypeGPU particle field takes over:
 * the dots burst out of the PG tile into the mosaic, tiles keep reshaping,
 * the pointer parts them and a click reshuffles the tile under it.
 */
export default function HeroMosaic() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  const wide = useSyncExternalStore<boolean | null>(
    subscribeWide,
    getWide,
    getWideOnServer
  );

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || wide === null) return;

    if (prefersReducedMotion() || !("gpu" in navigator)) {
      if (document.fonts) {
        document.fonts.ready.then(markHeroReady, markHeroReady);
      } else {
        markHeroReady();
      }
      return;
    }

    const layout = wide ? WIDE : NARROW;
    let field: MosaicField | null = null;
    let disposed = false;
    let visible = true;
    const cleanups: Array<() => void> = [];

    const sync = () => {
      if (!field) return;
      if (visible && document.visibilityState === "visible") field.start();
      else field.stop();
    };

    const toTiles = (clientX: number, clientY: number) => {
      const rect = stage.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * layout.cols,
        y: ((clientY - rect.top) / rect.height) * layout.rows,
      };
    };

    (async () => {
      try {
        const { createMosaicField } = await import("@/lib/gpu/mosaicField");
        const rect = stage.getBoundingClientRect();
        const memory =
          (navigator as Navigator & { deviceMemory?: number }).deviceMemory ??
          8;
        const created = await createMosaicField(canvas, {
          layout,
          palette: readPalette(),
          tilePx: rect.width / layout.cols,
          lite: memory <= 4,
        });
        if (disposed) {
          created.destroy();
          return;
        }
        field = created;
        field.resize(rect.width, rect.height, window.devicePixelRatio || 1);
        sync();
        await field.firstFrame;
        if (disposed) return;
        setLive(true);
        markHeroReady();
        await whenIntroDone();
        field?.reveal();
      } catch {
        // No adapter, a lost device or a shader the driver refused: the SVG
        // mosaic stays as the picture.
        markHeroReady();
      }
    })();

    const resizeObserver = new ResizeObserver(([entry]) => {
      if (!entry || !field) return;
      const { width, height } = entry.contentRect;
      field.resize(width, height, window.devicePixelRatio || 1);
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
      if (!field) return;
      const point = toTiles(event.clientX, event.clientY);
      const outside =
        point.x < -0.6 ||
        point.y < -0.6 ||
        point.x > layout.cols + 0.6 ||
        point.y > layout.rows + 0.6;
      field.setPointer(outside ? null : point);
    };
    const onLeave = () => field?.setPointer(null);
    const onDown = (event: PointerEvent) => {
      field?.poke(toTiles(event.clientX, event.clientY));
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
      field?.setPalette(readPalette());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    cleanups.push(() => themeObserver.disconnect());

    return () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
      field?.destroy();
      field = null;
      setLive(false);
    };
  }, [wide]);

  return (
    <div
      ref={stageRef}
      className="mosaic"
      data-live={live ? "" : undefined}
      aria-hidden="true"
    >
      <MosaicStill layout={WIDE} className="mosaic-still-wide" />
      <MosaicStill layout={NARROW} className="mosaic-still-narrow" />
      <canvas ref={canvasRef} className="mosaic-canvas" />
      <span className="mosaic-logo">
        <BlockMark className="h-auto w-[46%] text-[#0b0b0a]" />
      </span>
    </div>
  );
}
