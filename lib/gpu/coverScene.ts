/**
 * The blog index's card covers, drawn with TypeGPU (WebGPU): a liquid mesh
 * gradient in each card's tone, with a print texture picked by its seed
 * (halftone, flow lines, rings or pinstripes). One device and one pipeline
 * feed a canvas per card; each draw is one full-screen triangle and one
 * small uniform write.
 *
 * Calm until asked: idle covers drift slowly at 30fps. A hovered cover
 * flows faster, brightens and ripples out from the pointer. Only covers on
 * screen are drawn, the loop stops off screen, and a late-frame check
 * lowers the resolution on slow GPUs.
 *
 * Shaders are WGSL bodies (no `unplugin-typegpu`: no Turbopack support).
 * WGSL reserves many everyday words (`target`, `active`, `filter`, `set`,
 * `smooth`, …): keep them out of names here. Browser-only: import it
 * dynamically.
 */
import { tgpu, d } from "typegpu";

import type { Rgb } from "@/lib/gpu/palette";
import { canvasRatio, largest } from "@/lib/gpu/resolution";

export interface CoverSpec {
  /** Pattern and texture seed, 0..1. */
  seed: number;
  tone: readonly [Rgb, Rgb, Rgb];
}

export interface CoverSceneOptions {
  /** One per canvas, in the same order. */
  covers: readonly CoverSpec[];
  /** Touch or weak device: lower resolution, 30fps. */
  lite?: boolean;
  /** Reduced motion: one still frame per cover, no hover response. */
  still?: boolean;
}

export interface CoverScene {
  /** Resolves once the first frame has been drawn. */
  readonly firstFrame: Promise<void>;
  /** Re-reads each canvas' layout size (CSS px, before transforms). */
  resize(dpr: number): void;
  /** Whether cover `index` is on screen; hidden covers aren't drawn. */
  setVisible(index: number, visible: boolean): void;
  /** The hovered (or tapped) cover, -1 for none. */
  setHover(index: number): void;
  /** Pointer over cover `index` in its CSS px, or null when off it. */
  setPointer(point: { index: number; x: number; y: number } | null): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

/** All vec4f, so the WGSL layout has no padding: 6 × 4 floats. */
const Card = d.struct({
  /** canvas width px, height px, canvas px per CSS px, clock */
  size: d.vec4f,
  /** seed, hover energy 0..1, pointer reach 0..1, unused */
  look: d.vec4f,
  /** pointer x, y in canvas px */
  pointer: d.vec4f,
  toneA: d.vec4f,
  toneB: d.vec4f,
  toneC: d.vec4f,
});
const CARD_FLOATS = 24;

export async function createCoverScene(
  canvases: readonly HTMLCanvasElement[],
  options: CoverSceneOptions
): Promise<CoverScene> {
  const root = await tgpu.init();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const views = canvases.map((canvas, i) => {
    const spec = options.covers[i] ?? options.covers[0];
    return {
      canvas,
      context: root.configureContext({ canvas, alphaMode: "opaque" }),
      seed: spec?.seed ?? 0,
      tone:
        spec?.tone ??
        ([
          [0.2, 0.2, 1],
          [1, 0.35, 0.37],
          [1, 0.8, 0.66],
        ] as const),
      width: 0,
      height: 0,
      visible: true,
      energy: 0,
      reach: 0,
      // Start somewhere along the drift so covers don't all open alike.
      clock: (spec?.seed ?? 0) * 60,
      pointer: { x: -9999, y: -9999 },
    };
  });

  const cardBuffer = root.createBuffer(Card).$usage("uniform");
  const card = cardBuffer.as("uniform");
  const floats = new Float32Array(CARD_FLOATS);

  // --- Helpers ------------------------------------------------------------
  const hash = tgpu.fn([d.vec2f], d.f32)`(p) {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}`;

  const noise = tgpu.fn([d.vec2f], d.f32)`(p) {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2f(1.0, 0.0)), u.x),
    mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), u.x),
    u.y
  );
}`.$uses({ hash });

  const fbm = tgpu.fn([d.vec2f], d.f32)`(p) {
  var q = p;
  var sum = 0.0;
  var amp = 0.5;
  for (var k = 0; k < 3; k++) {
    sum += amp * noise(q);
    q = mat2x2f(1.6, 1.2, -1.2, 1.6) * q;
    amp *= 0.5;
  }
  return sum / 0.875;
}`.$uses({ noise });

  /** One colour point of the mesh: its colour weighted by closeness. */
  const blob = tgpu.fn([d.vec2f, d.vec2f, d.vec3f], d.vec4f)`(p, c, col) {
  let dd = p - c;
  let q = dot(dd, dd) + 0.012;
  // A steep falloff keeps each colour its own region instead of
  // averaging the set into one muddy tint.
  let w = 1.0 / (q * q * q);
  return vec4f(col * w, w);
}`;

  /** A ~1.5px line where x crosses a half-integer. */
  const hairline = tgpu.fn([d.f32, d.f32], d.f32)`(x, width) {
  return 1.0 - clamp(abs(fract(x) - 0.5) / max(width, 0.0001) - 0.25, 0.0, 1.0);
}`;

  // --- Pipeline -----------------------------------------------------------
  const vertex = tgpu.vertexFn({
    in: { vid: d.builtin.vertexIndex },
    out: { pos: d.builtin.position },
  })(/* wgsl */ `{
  var corners = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var result: Out;
  result.pos = vec4f(corners[in.vid], 0.0, 1.0);
  return result;
}`);

  const fragment = tgpu
    .fragmentFn({ in: { pos: d.builtin.position }, out: d.vec4f })(
      /* wgsl */ `{
  let size = max(card.size.xy, vec2f(1.0));
  let ratio = max(card.size.z, 0.25);
  let t = card.size.w;
  let seed = card.look.x;
  let energy = card.look.y;
  let reach = card.look.z;
  let uv = in.pos.xy / size;
  let aspect = size.x / size.y;
  var p = vec2f((uv.x - 0.5) * aspect, uv.y - 0.5);

  // Under the pointer: soft ripples spread out from it.
  let at = vec2f((card.pointer.x / size.x - 0.5) * aspect, card.pointer.y / size.y - 0.5);
  let rel = p - at;
  let dist = length(rel);
  let wave = sin(dist * 34.0 - t * 4.0) * exp(-dist * 4.5) * reach;
  p += rel / max(dist, 0.001) * wave * 0.02;

  // Liquid flow.
  let o = vec2f(seed * 37.1, seed * 91.7);
  let flow = vec2f(
    fbm(p * 1.4 + o + vec2f(t * 0.12, 0.0)),
    fbm(p * 1.4 + o.yx - vec2f(0.0, t * 0.1))
  );
  let q = p + (flow - vec2f(0.5)) * 0.75;

  // Mesh gradient: four colour points wander slowly round the cover.
  let s = seed * 6.2831;
  let ax = aspect * 0.4;
  var m = blob(q, vec2f(cos(t * 0.23 + s) * ax, sin(t * 0.19 + s * 1.3) * 0.36), card.toneA.rgb);
  m += blob(q, vec2f(cos(t * 0.17 + s + 2.1) * ax, sin(t * 0.21 + s + 1.4) * 0.36), card.toneB.rgb);
  m += blob(q, vec2f(cos(t * 0.13 + s + 4.2) * ax, sin(t * 0.16 + s + 3.6) * 0.36), card.toneC.rgb);
  m += blob(q, vec2f(cos(t * 0.11 + s + 5.3) * ax * 0.7, sin(t * 0.14 + s + 5.1) * 0.28),
    card.toneA.rgb);
  var col = m.rgb / m.w;
  // Depth: the flow folds the cover into lit ridges and deeper troughs.
  let fold = smoothstep(0.25, 0.8, flow.y);
  col *= 0.84 + fold * 0.26;
  // A little extra saturation, so the tones stay vivid after blending.
  let grey = dot(col, vec3f(0.299, 0.587, 0.114));
  col = mix(vec3f(grey), col, 1.22);

  // A satin sheen across the flow, brighter on hover.
  let band = sin((q.x * 0.9 + q.y * 1.4) * 5.0 + flow.x * 6.0 + t * 0.35);
  col += vec3f(1.0) * smoothstep(0.8, 1.0, band) * (0.1 + energy * 0.08);

  // The article's print texture: halftone, flow lines, rings or stripes.
  let kind = floor(fract(seed * 7.13) * 4.0);
  let lum = dot(col, vec3f(0.299, 0.587, 0.114));
  let fl = flow.x * 16.0;
  let flowLine = hairline(fl, fwidth(fl));
  let rr = length(q - vec2f(cos(s) * ax, sin(s) * 0.3)) * 12.0;
  let ringLine = hairline(rr, fwidth(rr));
  let st = (in.pos.x + in.pos.y) / (12.0 * ratio);
  let stripe = hairline(st, fwidth(st));
  let cellpos = fract(in.pos.xy / (8.0 * ratio)) - vec2f(0.5);
  let rad = 0.1 + (1.0 - lum) * 0.3;
  let dotv = 1.0 - smoothstep(rad - 0.08, rad + 0.08, length(cellpos));
  if (kind < 0.5) {
    col = mix(col, col * 0.72, dotv * 0.5);
  } else if (kind < 1.5) {
    col += vec3f(1.0) * flowLine * 0.16;
  } else if (kind < 2.5) {
    col += vec3f(1.0) * ringLine * 0.13;
  } else {
    col = mix(col, col * 0.8, stripe * 0.45);
  }

  // The pointer lights the cover a little.
  col += vec3f(1.0) * exp(-dist * dist / 0.05) * reach * 0.14;
  // Fine grain, so the gradient reads as printed rather than flat.
  col += (hash(in.pos.xy) - 0.5) * 0.04;
  // Ease off at the corners.
  let mid = uv - vec2f(0.5);
  col *= 1.0 - dot(mid, mid) * 0.4;
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}`
    )
    .$uses({ card, blob, fbm, hairline, hash });

  const pipeline = root.createRenderPipeline({
    vertex,
    fragment,
    targets: { format },
  });
  await pipeline.initAsync();

  // --- State --------------------------------------------------------------
  let dpr = 1;
  let quality = 1;
  let ratio = 1;
  let hover = -1;
  let pointer: { index: number; x: number; y: number } | null = null;

  const fit = () => {
    ratio = canvasRatio({
      dpr,
      ...largest(views),
      lite: options.lite,
      quality,
    });
    for (const view of views) {
      const w = Math.max(1, Math.round(view.width * ratio));
      const h = Math.max(1, Math.round(view.height * ratio));
      if (view.canvas.width !== w) view.canvas.width = w;
      if (view.canvas.height !== h) view.canvas.height = h;
    }
  };

  const write = (view: (typeof views)[number]) => {
    const scale = view.width > 0 ? view.canvas.width / view.width : ratio;
    floats[0] = view.canvas.width;
    floats[1] = view.canvas.height;
    floats[2] = scale;
    floats[3] = view.clock;
    floats[4] = view.seed;
    floats[5] = view.energy;
    floats[6] = view.reach;
    floats[7] = 0;
    floats[8] = view.pointer.x * scale;
    floats[9] = view.pointer.y * scale;
    const put = (offset: number, rgb: Rgb) => {
      floats[offset] = rgb[0];
      floats[offset + 1] = rgb[1];
      floats[offset + 2] = rgb[2];
      floats[offset + 3] = 1;
    };
    put(12, view.tone[0]);
    put(16, view.tone[1]);
    put(20, view.tone[2]);
    cardBuffer.write(floats.buffer);
  };

  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });
  let drewFirst = false;

  const draw = () => {
    let drew = false;
    for (const view of views) {
      if (!view.visible || view.width < 2 || view.height < 2) continue;
      // Queue order keeps each write paired with the pass submitted after it.
      write(view);
      pipeline
        .withColorAttachment({
          view: view.context,
          clearValue: [0, 0, 0, 1],
          loadOp: "clear",
          storeOp: "store",
        })
        .draw(3);
      drew = true;
    }
    if (drew && !drewFirst) {
      drewFirst = true;
      root.device.queue
        .onSubmittedWorkDone()
        .then(resolveFirstFrame, resolveFirstFrame);
    }
  };

  // --- Loop ---------------------------------------------------------------
  let frameId = 0;
  let running = false;
  let destroyed = false;
  let lastFrame = 0;
  let lastDraw = 0;
  let late = 0;
  let sampled = 0;

  const frame = (now: number) => {
    if (!running || destroyed) return;
    frameId = requestAnimationFrame(frame);
    const busy =
      !options.lite &&
      (hover >= 0 || views.some((v) => v.energy > 0.01 || v.reach > 0.01));
    // Idle covers barely move: 30fps is plenty.
    if (!busy && lastDraw && now - lastDraw < 31) return;
    const gap = lastFrame ? now - lastFrame : 16;
    lastFrame = now;
    lastDraw = now;
    const dt = Math.min(gap / 1000, 1 / 20);

    // Slow GPU: frames well past their slot for a while, render smaller.
    if (gap < 250) {
      sampled += 1;
      if (gap > (busy ? 28 : 45)) late += 1;
      if (sampled >= 40) {
        if (late / sampled > 0.5 && quality > 0.6) {
          quality = Math.max(0.6, quality * 0.8);
          fit();
        }
        sampled = 0;
        late = 0;
      }
    }

    const ease = 1 - Math.exp(-dt * 6);
    views.forEach((view, i) => {
      view.energy += ((i === hover ? 1 : 0) - view.energy) * ease;
      const reachGoal = pointer && pointer.index === i ? 1 : 0;
      view.reach += (reachGoal - view.reach) * ease;
      view.clock += dt * (0.35 + view.energy * 1.1);
    });
    draw();
  };

  return {
    firstFrame,
    resize(pixelRatio) {
      dpr = pixelRatio;
      for (const view of views) {
        view.width = view.canvas.clientWidth;
        view.height = view.canvas.clientHeight;
      }
      fit();
      draw();
    },
    setVisible(index, visible) {
      const view = views[index];
      if (!view || view.visible === visible) return;
      view.visible = visible;
      if (visible && !running) draw();
    },
    setHover(index) {
      if (options.still) return;
      hover = index;
    },
    setPointer(point) {
      if (options.still) return;
      pointer = point;
      const view = point ? views[point.index] : undefined;
      if (view && point) view.pointer = { x: point.x, y: point.y };
    },
    start() {
      if (options.still) {
        draw();
        return;
      }
      if (running || destroyed) return;
      running = true;
      lastFrame = 0;
      lastDraw = 0;
      frameId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(frameId);
    },
    destroy() {
      destroyed = true;
      running = false;
      cancelAnimationFrame(frameId);
      resolveFirstFrame();
      root.destroy();
    },
  };
}
