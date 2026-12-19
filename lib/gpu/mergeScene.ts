/**
 * The open-source merge graph, live: TypeGPU (WebGPU) draws the layout from
 * `mergeLayout.ts` on an ink panel, in one full-screen fragment pass.
 *
 * - `play()` (once, when the graph comes into view) replays the merges in
 *   order at a fixed, calm pace: an invisible playhead moves through time,
 *   the owner's line grows behind it, each pull request's curve rises to
 *   its repository's trunk, and when it lands the node lights up and a
 *   coral ring goes off. It is not tied to the scroll, so it never races
 *   ahead or rewinds under a fast scroll. The trunk downstream of a merge
 *   carries a blue glow, so busy repositories shine brighter.
 * - Once the sweep is over the graph idles: a packet keeps travelling up
 *   each curve and on down its trunk.
 * - A lane or a single pull request can be put in focus (`setFocus`) from
 *   the DOM (hovering a repository label or a PR in the list); the rest
 *   dims. The pointer adds a soft spotlight.
 *
 * Built like the hobby windows: no MSAA, depth or textures, one small
 * uniform write per frame, a capped pixel ratio, frames only while running,
 * and a governor that steps resolution and frame rate down under slow
 * frames (and back up). Shaders are WGSL bodies; WGSL reserves many
 * everyday words (`active`, `target`, `smooth`, `move`, `match`, …): keep
 * them out of names here. Browser-only: import it dynamically.
 */
import { tgpu, d } from "typegpu";

import type { Rgb, ScenePalette } from "@/lib/gpu/palette";
import { canvasRatio } from "@/lib/gpu/resolution";
import {
  MAX_BRANCHES,
  MAX_LANES,
  type MergeGraph,
} from "@/lib/gpu/mergeLayout";

export interface MergePalette extends ScenePalette {
  /** The panel behind the graph. */
  ink: Rgb;
}

export interface MergeSceneOptions {
  graph: MergeGraph;
  palette: MergePalette;
  /** Weak or touch device: lower resolution, 30fps. */
  lite?: boolean;
}

export interface MergeScene {
  /** Resolves once the first frame has been drawn. */
  readonly firstFrame: Promise<void>;
  /** Re-reads the canvas' layout size (CSS px). */
  resize(dpr: number): void;
  /** Replays the merges once (later calls do nothing). */
  play(): void;
  /** Lane and branch in focus (-1 for none); the rest dims. */
  setFocus(lane: number, branch: number): void;
  /** Pointer over the canvas in CSS px, or null. */
  setPointer(point: { x: number; y: number } | null): void;
  setPalette(palette: MergePalette): void;
  /**
   * Called with how many drawn merges the playhead has passed in each lane
   * whenever that changes, and whether the sweep is over.
   */
  onCounts(listener: (counts: number[], done: boolean) => void): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

/** All vec4f, so the WGSL layout has no padding. */
const Graph = d.struct({
  /** canvas width px, height px, pixel ratio, clock seconds */
  size: d.vec4f,
  /** playhead x, focus lane, focus branch, lane count */
  state: d.vec4f,
  /** pointer x px, y px, strength, branch count */
  pointer: d.vec4f,
  /** owner's line y, unused ×3 */
  misc: d.vec4f,
  /** y, unused ×3 */
  lanes: d.arrayOf(d.vec4f, MAX_LANES),
  /** x0, x1, lane, clock when the playhead merged it (-1: not yet) */
  branches: d.arrayOf(d.vec4f, MAX_BRANCHES),
  ink: d.vec4f,
  clay: d.vec4f,
  accent: d.vec4f,
  signal: d.vec4f,
});
const LANES_AT = 16;
const BRANCHES_AT = LANES_AT + MAX_LANES * 4;
const PALETTE_AT = BRANCHES_AT + MAX_BRANCHES * 4;
const GRAPH_FLOATS = PALETTE_AT + 16;

/** Playhead x at the start and end of the replay: just off the plot. */
const HEAD_START = -0.03;
const HEAD_END = 1.08;
/** Playhead x past which the sweep counts as done. */
const HEAD_DONE = 1.0;
/** How long the replay takes, seconds. */
const PLAY_SECONDS = 5.5;

/** Frame pacing the governor treats as struggling (ms between frames). */
const SLOW_MS = 24;
const SAMPLE_FRAMES = 45;

export async function createMergeScene(
  canvas: HTMLCanvasElement,
  options: MergeSceneOptions
): Promise<MergeScene> {
  const { graph } = options;
  const root = await tgpu.init();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const context = root.configureContext({ canvas, alphaMode: "premultiplied" });

  const graphBuffer = root.createBuffer(Graph).$usage("uniform");
  const uniforms = graphBuffer.as("uniform");
  const floats = new Float32Array(GRAPH_FLOATS);

  const hash = tgpu.fn([d.f32], d.f32)`(n) {
  return fract(sin(n * 91.345) * 47453.5453);
}`;

  /** 1 inside a line `width` css px wide at distance `dist` css px, AA'd. */
  const line = tgpu.fn([d.f32, d.f32], d.f32)`(dist, width) {
  return 1.0 - smoothstep(width * 0.5 - 0.6, width * 0.5 + 0.6, dist);
}`;

  /** Height of a curve from the owner's line (y0) to its trunk (y1) at x. */
  const curveY = tgpu.fn(
    [d.f32, d.f32, d.f32, d.f32, d.f32],
    d.f32
  )`(x, x0, x1, y0, y1) {
  let s = clamp((x - x0) / (x1 - x0), 0.0, 1.0);
  return mix(y0, y1, s * s * (3.0 - 2.0 * s));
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
    .fragmentFn({
      in: { pos: d.builtin.position },
      out: d.vec4f,
    })(
      /* wgsl */ `{
  let w = uniforms.size.x;
  let h = uniforms.size.y;
  let dpr = uniforms.size.z;
  let clock = uniforms.size.w;
  let px = in.pos.xy;
  let uv = px / vec2f(w, h);
  // CSS px per uv unit, for distances that stay crisp at any size.
  let scale = vec2f(w, h) / dpr;

  let headX = uniforms.state.x;
  let focusLane = i32(uniforms.state.y);
  let focusBranch = i32(uniforms.state.z);
  let laneCount = i32(uniforms.state.w);
  let branchCount = i32(uniforms.pointer.w);
  let youY = uniforms.misc.x;
  let idle = smoothstep(${HEAD_DONE.toFixed(2)}, ${(HEAD_DONE + 0.05).toFixed(2)}, headX);

  let ink = uniforms.ink.rgb;
  let pale = mix(uniforms.clay.rgb, vec3f(0.93, 0.95, 1.0), 0.65);
  // The accent, lifted when it is too deep to glow on the ink panel.
  let accentLum = dot(uniforms.accent.rgb, vec3f(0.299, 0.587, 0.114));
  let glowCol = mix(uniforms.accent.rgb, vec3f(1.0), select(0.08, 0.34, accentLum < 0.45));
  let coral = uniforms.signal.rgb;

  var col = ink;

  // Blueprint dot grid, every 28 css px.
  let cell = 28.0 * dpr;
  let gridD = length((fract(px / cell) - vec2f(0.5)) * cell) / dpr;
  col += pale * 0.07 * (1.0 - smoothstep(0.7, 1.5, gridD));

  // Pointer spotlight.
  let pointerD = length(px - uniforms.pointer.xy) / dpr;
  let spot = uniforms.pointer.z * exp(-pointerD * pointerD / 39200.0);
  col += glowCol * spot * 0.09;

  // Trunks: one per repository, fading in from the left edge.
  for (var i = 0; i < ${MAX_LANES}; i++) {
    if (i >= laneCount) { break; }
    let laneY = uniforms.lanes[i].x;
    let dy = abs(uv.y - laneY) * scale.y;
    let lit = select(0.0, 1.0, focusLane == i);
    let dim = select(1.0, 0.4, focusLane >= 0 && focusLane != i);
    let fadeIn = smoothstep(0.0, 0.05, uv.x) * (1.0 - smoothstep(0.97, 1.0, uv.x) * 0.6);
    col += pale * (line(dy, 1.4) * (0.26 + lit * 0.34) + exp(-dy * dy / 30.0) * 0.035) * dim * fadeIn;
  }

  // The owner's line, grown up to the playhead.
  let youDy = abs(uv.y - youY) * scale.y;
  let youEnd = 1.0 - smoothstep(headX, headX + 0.003, uv.x);
  let youFade = smoothstep(0.0, 0.04, uv.x);
  let youDim = select(1.0, 0.55, focusLane >= 0);
  col += glowCol * (line(youDy, 2.2) * 0.9 + exp(-youDy * youDy / 40.0) * 0.18) * youEnd * youFade * youDim;

  // Pull requests.
  for (var j = 0; j < ${MAX_BRANCHES}; j++) {
    if (j >= branchCount) { break; }
    let b = uniforms.branches[j];
    let x1 = b.y;
    // At least 36 css px wide, so curves stay curves on a phone.
    let x0 = max(0.0, min(b.x, x1 - 36.0 / scale.x));
    let li = i32(b.z);
    let mergedClock = b.w;
    // Everything a branch draws sits right of x0 (bar its flash ring).
    if (uv.x < x0 - 90.0 / scale.x) { continue; }

    let laneY = uniforms.lanes[li].x;
    var dim = 1.0;
    if (focusBranch >= 0) {
      dim = select(0.25, 1.0, focusBranch == j);
    } else if (focusLane >= 0) {
      dim = select(0.25, 1.0, focusLane == li);
    }
    let hot = select(0.0, 1.0, focusBranch == j);
    let reach = min(x1, headX);

    // The curve, drawn up to the playhead.
    let lowY = max(youY, laneY) + 16.0 / scale.y;
    let highY = min(youY, laneY) - 16.0 / scale.y;
    if (reach > x0 && uv.x < reach + 16.0 / scale.x && uv.y < lowY && uv.y > highY) {
      let tipY = curveY(reach, x0, x1, youY, laneY);
      var dist = 0.0;
      if (uv.x > reach) {
        dist = length((uv - vec2f(reach, tipY)) * scale);
      } else if (uv.x < x0) {
        dist = length((uv - vec2f(x0, youY)) * scale);
      } else {
        // Vertical gap at this x, and horizontal gap at this y (the
        // smoothstep inverted); together they hold on flat and steep parts.
        let gapY = abs(uv.y - curveY(uv.x, x0, x1, youY, laneY)) * scale.y;
        var gapX = 1e4;
        let rise = (uv.y - youY) / (laneY - youY);
        if (rise >= 0.0 && rise <= 1.0) {
          let s = 0.5 - sin(asin(1.0 - 2.0 * rise) / 3.0);
          let xb = x0 + (x1 - x0) * s;
          if (xb <= reach) { gapX = abs(uv.x - xb) * scale.x; }
        }
        dist = gapX * gapY / sqrt(gapX * gapX + gapY * gapY + 1e-4);
      }
      let width = 2.0 + hot * 1.2;
      col += glowCol * (line(dist, width) * 0.95 + exp(-dist * dist / (14.0 + hot * 50.0)) * (0.2 + hot * 0.35)) * dim;

      // A spark at the tip while it is still on its way.
      if (headX < x1) {
        let tipD = length((uv - vec2f(reach, tipY)) * scale);
        col += mix(glowCol, vec3f(1.0), 0.6) * exp(-tipD * tipD / 10.0) * 1.2 * dim;
      }
    }

    // Where it left the owner's line: a small commit dot.
    if (headX >= x0) {
      let commitD = length((uv - vec2f(x0, youY)) * scale);
      col = mix(col, ink, 1.0 - smoothstep(3.6, 4.6, commitD));
      col += glowCol * line(commitD, 5.0) * 0.9 * dim;
    }

    if (headX >= x1) {
      let nodeD = length((uv - vec2f(x1, laneY)) * scale);
      let laneDy = abs(uv.y - laneY) * scale.y;

      // Downstream of the merge the trunk carries the change.
      if (uv.x > x1 && laneDy < 14.0) {
        let carry = exp(-(uv.x - x1) * 2.6);
        col += glowCol * (line(laneDy, 1.6) * 0.45 + exp(-laneDy * laneDy / 20.0) * 0.1) * carry * dim;
      }

      // The merge node: a ring around a punched-out centre.
      col = mix(col, ink, 1.0 - smoothstep(4.4, 5.4, nodeD));
      col += glowCol * (line(abs(nodeD - 5.0), 1.8 + hot) + exp(-nodeD * nodeD / 70.0) * (0.3 + hot * 0.5)) * dim;
      col += mix(glowCol, vec3f(1.0), 0.7) * (1.0 - smoothstep(1.4, 2.4, nodeD)) * dim;

      // The moment it merges: a coral ring goes off.
      let age = clock - mergedClock;
      if (mergedClock >= 0.0 && age < 1.4) {
        let fade = 1.0 - age / 1.4;
        let radius = 6.0 + age * 52.0;
        col += coral * line(abs(nodeD - radius), 2.0) * fade * fade;
        col += coral * exp(-nodeD * nodeD / 50.0) * fade * 0.9;
      }

      // Idle: a packet climbs the curve, then rides the trunk downstream.
      if (idle > 0.0) {
        let phase = fract(clock * 0.09 + hash(f32(j) + 1.0));
        var dotPos = vec2f(0.0);
        var dotA = 0.0;
        if (phase < 0.5) {
          let s = phase / 0.5;
          let x = mix(x0, x1, s);
          dotPos = vec2f(x, curveY(x, x0, x1, youY, laneY));
          dotA = smoothstep(0.0, 0.08, s);
        } else {
          let s = (phase - 0.5) / 0.5;
          dotPos = vec2f(mix(x1, 1.05, s), laneY);
          dotA = 1.0 - smoothstep(0.55, 1.0, s);
        }
        let dotD = length((uv - dotPos) * scale);
        col += mix(glowCol, vec3f(1.0), 0.55) * exp(-dotD * dotD / 5.0) * dotA * idle * dim;
      }
    }
  }

  return vec4f(col, 1.0);
}`
    )
    .$uses({ uniforms, hash, line, curveY });

  const pipeline = root.createRenderPipeline({
    vertex,
    fragment,
    targets: { format },
  });
  await pipeline.initAsync();

  // --- State --------------------------------------------------------------
  let palette = options.palette;
  const lanes = graph.lanes.slice(0, MAX_LANES);
  const branches = graph.branches.slice(0, MAX_BRANCHES);
  /** Scene clock when the playhead last passed each merge, -1 if it hasn't. */
  const mergedAt = branches.map(() => -1);
  let clock = 0;
  /** Scene clock when the replay started, -1 before `play()`. */
  let playedAt = -1;
  let head = HEAD_START;
  let focusLane = -1;
  let focusBranch = -1;
  let pointer: { x: number; y: number } | null = null;
  let pointerStrength = 0;
  let countsListener: ((counts: number[], done: boolean) => void) | null = null;
  let lastCounts = "";

  let width = 0;
  let height = 0;
  let dpr = 1;
  const tiers = [
    { quality: 1, fps: 60 },
    { quality: 1, fps: 30 },
    { quality: 0.8, fps: 30 },
    { quality: 0.65, fps: 24 },
  ] as const;
  // Lite devices start at a lower frame rate, never a lower resolution.
  const floor = options.lite ? 1 : 0;
  let tier = floor;
  let quality: number = tiers[tier]!.quality;
  let interval = 1000 / tiers[tier]!.fps;
  let ratio = 1;

  const fit = () => {
    ratio = canvasRatio({ dpr, width, height, lite: options.lite, quality });
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  };

  const write = () => {
    floats[0] = canvas.width;
    floats[1] = canvas.height;
    floats[2] = ratio;
    floats[3] = clock;
    floats[4] = head;
    floats[5] = focusLane;
    floats[6] = focusBranch;
    floats[7] = lanes.length;
    floats[8] = (pointer?.x ?? -1e4) * ratio;
    floats[9] = (pointer?.y ?? -1e4) * ratio;
    floats[10] = pointerStrength;
    floats[11] = branches.length;
    floats[12] = graph.youY;
    lanes.forEach((lane, i) => {
      floats[LANES_AT + i * 4] = lane.y;
    });
    branches.forEach((branch, i) => {
      const o = BRANCHES_AT + i * 4;
      floats[o] = branch.x0;
      floats[o + 1] = branch.x1;
      floats[o + 2] = branch.lane;
      floats[o + 3] = mergedAt[i]!;
    });
    const put = (offset: number, rgb: Rgb) => {
      floats[offset] = rgb[0];
      floats[offset + 1] = rgb[1];
      floats[offset + 2] = rgb[2];
      floats[offset + 3] = 1;
    };
    put(PALETTE_AT, palette.ink);
    put(PALETTE_AT + 4, palette.clay);
    put(PALETTE_AT + 8, palette.accent);
    put(PALETTE_AT + 12, palette.signal);
    graphBuffer.write(floats.buffer);
  };

  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });
  let drewFirst = false;

  const draw = () => {
    if (width < 2 || height < 2) return;
    write();
    const encoder = root.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: context,
          clearValue: [0, 0, 0, 0],
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pipeline.with(pass).draw(3);
    pass.end();
    encoder.submit();
    if (!drewFirst) {
      drewFirst = true;
      root.device.queue
        .onSubmittedWorkDone()
        .then(resolveFirstFrame, resolveFirstFrame);
    }
  };

  /** Marks merges the playhead has passed and reports the lane counts. */
  const settle = () => {
    const counts = lanes.map(() => 0);
    branches.forEach((branch, i) => {
      const passed = head >= branch.x1;
      if (passed && mergedAt[i]! < 0) mergedAt[i] = clock;
      if (!passed) mergedAt[i] = -1;
      if (passed) counts[branch.lane] = (counts[branch.lane] ?? 0) + 1;
    });
    const done = head >= HEAD_DONE;
    const key = `${counts.join(",")}|${done}`;
    if (key !== lastCounts) {
      lastCounts = key;
      countsListener?.(counts, done);
    }
  };

  // --- Loop and governor -------------------------------------------------
  let frameId = 0;
  let running = false;
  let destroyed = false;
  let lastFrame = 0;
  let lastDraw = 0;
  let slowFrames = 0;
  let sampled = 0;
  let calmWindows = 0;

  const setTier = (next: number) => {
    tier = Math.min(Math.max(next, floor), tiers.length - 1);
    quality = tiers[tier]!.quality;
    interval = 1000 / tiers[tier]!.fps;
    fit();
  };

  const govern = (gap: number) => {
    // Gaps over 250ms are tab switches or a one-off hitch: ignore them.
    if (gap > 250) return;
    sampled += 1;
    if (gap > Math.max(SLOW_MS, interval * 1.5)) slowFrames += 1;
    if (sampled < SAMPLE_FRAMES) return;
    const share = slowFrames / sampled;
    sampled = 0;
    slowFrames = 0;
    if (share > 0.5) {
      calmWindows = 0;
      if (tier < tiers.length - 1) setTier(tier + 1);
    } else if (share < 0.1 && ++calmWindows >= 4) {
      calmWindows = 0;
      if (tier > floor) setTier(tier - 1);
    }
  };

  const frame = (now: number) => {
    if (!running || destroyed) return;
    frameId = requestAnimationFrame(frame);
    // Capped at the tier's rate: 120Hz screens draw every other frame.
    if (lastDraw && now - lastDraw < interval - 2) return;
    const gap = lastFrame ? now - lastFrame : 16;
    lastFrame = now;
    lastDraw = now;
    const dt = Math.min(gap / 1000, 1 / 20);
    govern(gap);

    clock += dt;
    // The replay runs on the scene clock, eased in and out.
    if (playedAt >= 0) {
      const t = Math.min(1, (clock - playedAt) / PLAY_SECONDS);
      const eased = 0.5 - Math.cos(Math.PI * t) / 2;
      head = HEAD_START + (HEAD_END - HEAD_START) * eased;
    }
    const strength = pointer ? 1 : 0;
    pointerStrength += (strength - pointerStrength) * (1 - Math.exp(-dt * 6));
    settle();
    draw();
  };

  return {
    firstFrame,
    resize(pixelRatio) {
      dpr = pixelRatio;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      fit();
      if (!running) draw();
    },
    play() {
      if (playedAt < 0) playedAt = clock;
    },
    setFocus(lane, branch) {
      focusLane = lane;
      focusBranch = branch;
    },
    setPointer(point) {
      pointer = point;
    },
    setPalette(next) {
      palette = next;
      if (!running) draw();
    },
    onCounts(listener) {
      countsListener = listener;
      lastCounts = "";
    },
    start() {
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
