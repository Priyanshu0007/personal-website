/**
 * "Off the clock": four small living windows, one per hobby, drawn with
 * TypeGPU (WebGPU). Each window is its own canvas inside its card (the
 * cards ride a scroll-driven wheel and turn, so one overlay canvas could
 * not follow them); one device, one pipeline and one full-screen draw per
 * window feed them all:
 *
 * 0. Swimming: a pool from above, caustics, lane ropes, a swimmer and
 *    ripples under the pointer.
 * 1. Cycling: a bike rolling past parallax hills, wheels spinning.
 * 2. Story games: a pixel-art night with a floating save crystal.
 * 3. HIIT: a heart-rate trace sweeping past interval bars.
 *
 * The fragment shader picks the window from the one rect that is set and
 * masks it to the rounded corners. Built to hold up on weak hardware:
 *
 * - no MSAA, no depth, no textures, one small uniform write per window;
 * - resolution capped (lower still on low-memory devices);
 * - frames only while the section is on screen and the tab is visible, and
 *   only for the windows that are on screen;
 * - a governor watches frame pacing and steps down resolution, then frame
 *   rate (60 → 30 → 24fps), and back up once frames are on time; the
 *   windows keep playing on any device.
 *
 * Shaders are WGSL bodies (no `unplugin-typegpu`: no Turbopack support).
 * WGSL reserves many everyday words (`active`, `target`, `filter`, …):
 * keep them out of names here. Browser-only: import it dynamically.
 */
import { tgpu, d } from "typegpu";

import type { Rgb, ScenePalette } from "@/lib/gpu/palette";
import { canvasRatio, largest } from "@/lib/gpu/resolution";

export type HobbyPalette = ScenePalette;

export interface HobbySceneOptions {
  palette: HobbyPalette;
  /** Low-memory or few-core device: lower resolution, 30fps. */
  lite?: boolean;
  /** Draw a single still frame instead of animating. */
  still?: boolean;
  /** Corner radius of the windows, CSS pixels. */
  radius?: number;
}

export interface HobbyScene {
  /** Resolves once the first frame has been drawn. */
  readonly firstFrame: Promise<void>;
  /** Re-reads each canvas' layout size (CSS px, before transforms). */
  resize(dpr: number): void;
  /** Whether window `index` is on screen; hidden windows aren't drawn. */
  setVisible(index: number, visible: boolean): void;
  /** Pointer over window `index`, in window-local 0..1, or null. */
  setPointer(point: { index: number; u: number; v: number } | null): void;
  /** Window under the pointer (or tapped), -1 for none. */
  setHover(index: number): void;
  setPalette(palette: HobbyPalette): void;
  start(): void;
  stop(): void;
  destroy(): void;
}

export const HOBBY_WINDOWS = 4;

/** All vec4f, so the WGSL layout has no padding: 13 × 4 floats. */
const Board = d.struct({
  /** canvas width px, height px, pixel ratio, corner radius px */
  size: d.vec4f,
  rects: d.arrayOf(d.vec4f, HOBBY_WINDOWS),
  /** per-window hover energy 0..1 */
  energy: d.vec4f,
  /** per-window animation clock (seconds, sped up by energy) */
  clock: d.vec4f,
  /** pointer u, v, window index, strength */
  pointer: d.vec4f,
  world: d.vec4f,
  clay: d.vec4f,
  shade: d.vec4f,
  accent: d.vec4f,
  signal: d.vec4f,
});
const BOARD_FLOATS = 52;

/** Frame pacing the governor treats as struggling (ms between frames). */
const SLOW_MS = 24;
const SAMPLE_FRAMES = 45;

export async function createHobbyScene(
  canvases: readonly HTMLCanvasElement[],
  options: HobbySceneOptions
): Promise<HobbyScene> {
  const root = await tgpu.init();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const views = canvases.slice(0, HOBBY_WINDOWS).map((canvas) => ({
    canvas,
    context: root.configureContext({ canvas, alphaMode: "premultiplied" }),
    width: 0,
    height: 0,
    visible: true,
  }));

  const boardBuffer = root.createBuffer(Board).$usage("uniform");
  const board = boardBuffer.as("uniform");
  const floats = new Float32Array(BOARD_FLOATS);

  // --- Helpers ------------------------------------------------------------
  const hash = tgpu.fn([d.vec2f], d.f32)`(p) {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453);
}`;

  /** Distance from p to the segment a-b. */
  const segment = tgpu.fn([d.vec2f, d.vec2f, d.vec2f], d.f32)`(p, a, b) {
  let pa = p - a;
  let ba = b - a;
  let h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}`;

  /** Tileable water caustics (after Dave Hoskins), 4 iterations. */
  const caustic = tgpu.fn([d.vec2f, d.f32], d.f32)`(p, t) {
  let tau = 6.28318;
  let q = (p * tau) % vec2f(tau) - vec2f(250.0);
  var i = q;
  var c = 1.0;
  let inten = 0.005;
  for (var n = 0; n < 4; n++) {
    let tt = t * (1.0 - (3.5 / f32(n + 1)));
    i = q + vec2f(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2f(q.x / (sin(i.x + tt) / inten), q.y / (cos(i.y + tt) / inten)));
  }
  c = c / 4.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}`;

  /** 1 inside a stroke of `width` px around distance `dist` (in uv), AA'd. */
  const stroke = tgpu.fn([d.f32, d.f32, d.f32], d.f32)`(dist, width, hpx) {
  return 1.0 - smoothstep(width * 0.5 - 0.75, width * 0.5 + 0.75, dist * hpx);
}`;

  /** Light marks (foam, dashes, bodies) that read on either theme. */
  const foam = tgpu.fn([], d.vec3f)`() {
  let lum = dot(board.world.rgb, vec3f(0.299, 0.587, 0.114));
  return select(board.clay.rgb, mix(board.world.rgb, vec3f(1.0), 0.72), lum < 0.35);
}`.$uses({ board });

  /** Dark marks (wheels, cranks) that read on either theme. */
  const ink = tgpu.fn([], d.vec3f)`() {
  let lum = dot(board.world.rgb, vec3f(0.299, 0.587, 0.114));
  return select(board.shade.rgb * 0.55, mix(board.shade.rgb, vec3f(1.0), 0.35), lum < 0.35);
}`.$uses({ board });

  // --- 0. Swimming --------------------------------------------------------
  const swim = tgpu.fn([d.vec2f, d.vec4f], d.vec3f)`(uv, info) {
  let aspect = info.x;
  let t = info.y;
  let e = info.z;
  let hpx = info.w;
  let p = vec2f(uv.x * aspect, uv.y);
  let white = foam();
  let lum = dot(board.world.rgb, vec3f(0.299, 0.587, 0.114));
  let night = lum < 0.35;

  // Pool water: real aqua, toned toward the page in dark mode.
  let aqua = vec3f(0.36, 0.78, 0.9);
  let aquaDeep = vec3f(0.08, 0.47, 0.75);
  let shallow = select(aqua, mix(aqua, board.world.rgb, 0.55), night);
  let deep = select(aquaDeep, mix(aquaDeep, board.world.rgb, 0.45), night);
  var col = mix(shallow, deep, 0.2 + uv.y * 0.55);

  // The floor, seen through a moving surface.
  let wobble = vec2f(sin(p.y * 11.0 + t * 1.4), cos(p.x * 9.0 + t * 1.2)) * 0.008;
  let fp = p + wobble;
  let tile = abs(fract(fp * vec2f(9.0, 9.0)) - vec2f(0.5));
  let grout = smoothstep(0.43, 0.48, max(tile.x, tile.y));
  col = mix(col, deep, grout * 0.18);

  // Lane markings on the floor: a dark stripe down each lane, T at each end.
  for (var lane = 0; lane < 3; lane++) {
    let ly = (f32(lane) + 0.5) / 3.0;
    let stripe = stroke(abs(fp.y - ly), 7.0, hpx) *
      step(0.1 * aspect, fp.x) * step(fp.x, 0.9 * aspect);
    let tee = (stroke(abs(fp.x - 0.1 * aspect), 7.0, hpx) + stroke(abs(fp.x - 0.9 * aspect), 7.0, hpx)) *
      step(abs(fp.y - ly), 0.055);
    col = mix(col, deep * 0.55, clamp(stripe + tee, 0.0, 1.0) * 0.5);
  }

  // Sharp caustic net dancing on top.
  let c = caustic(p * 1.6 + vec2f(t * 0.015, t * 0.008), t * 0.5 + 23.0);
  col = mix(col, white, clamp(c * 1.6, 0.0, 1.0) * (0.55 + e * 0.25));

  // Lane ropes: rounded floats, white with a coral run near the walls.
  for (var k = 1; k < 3; k++) {
    let y = f32(k) / 3.0;
    let cellx = fract(p.x * 16.0) - 0.5;
    let bead = length(vec2f(cellx / 16.0, (uv.y - y))) * hpx;
    let beadMask = 1.0 - smoothstep(3.0, 4.2, bead);
    let nearWall = p.x < 0.16 * aspect || p.x > 0.84 * aspect;
    let tint = select(white, board.signal.rgb, nearWall);
    col = mix(col, deep * 0.6, (1.0 - smoothstep(3.0, 6.5, bead)) * 0.25);
    col = mix(col, tint, beadMask);
  }

  // Two swimmers doing freestyle lengths in the outer lanes.
  for (var k = 0; k < 2; k++) {
    let laneY = select(1.0 / 6.0, 5.0 / 6.0, k == 1);
    let cycle = t * (0.26 + f32(k) * 0.06) + f32(k) * 2.4;
    let along = 0.5 - 0.5 * cos(cycle);
    let dir = select(-1.0, 1.0, sin(cycle) > 0.0);
    let fwd = vec2f(dir, 0.0);
    let head = vec2f((0.13 + 0.74 * along) * aspect, laneY);
    let hips = head - fwd * 0.075;
    let feet = head - fwd * 0.13 + vec2f(0.0, sin(t * 9.0 + f32(k)) * 0.008);

    // V-shaped wake fanning out behind.
    let back = (head.x - p.x) * dir;
    let spread = abs(uv.y - laneY);
    let arms2 = abs(spread - back * 0.32);
    let wakeFade = step(0.0, back) * (1.0 - smoothstep(0.0, 0.42, back));
    col = mix(col, white, stroke(arms2, 2.5 + back * 10.0, hpx) * wakeFade * 0.7);
    let trail = exp(-spread * 40.0) * wakeFade * (0.5 + 0.5 * sin(back * 90.0 - t * 10.0));
    col = mix(col, white, clamp(trail, 0.0, 1.0) * 0.45);

    // Body, legs and the two arms turning over.
    let skin = select(vec3f(0.98, 0.86, 0.76), vec3f(0.86, 0.74, 0.66), night);
    var body = segment(p, head - fwd * 0.02, hips);
    body = min(body, segment(p, hips, feet) + 0.0025);
    col = mix(col, skin, stroke(body, 8.0, hpx));
    let armPhase = t * 4.5 + f32(k) * 1.7;
    for (var arm = 0; arm < 2; arm++) {
      let ph = armPhase + f32(arm) * 3.14159;
      let side = select(-1.0, 1.0, arm == 1);
      let shoulder = head - fwd * 0.022 + vec2f(0.0, side * 0.016);
      let reach = cos(ph);
      let hand = shoulder + fwd * (0.06 * reach) + vec2f(0.0, side * 0.012 * (1.0 - abs(reach)));
      let lift = max(sin(ph), 0.0);
      col = mix(col, skin, stroke(segment(p, shoulder, hand), 4.0 + lift * 2.0, hpx));
      // Splash where a hand enters the water.
      let splash = (1.0 - smoothstep(0.0, 0.5, abs(reach - 1.0))) * (1.0 - lift);
      col = mix(col, white, stroke(length(p - hand), 9.0 * splash, hpx) * splash * 0.8);
    }
    let cap = select(board.signal.rgb, board.accent.rgb, k == 1);
    col = mix(col, cap, stroke(length(p - head), 10.0, hpx));
  }

  // Ripples where the pointer touches the water.
  if (board.pointer.z == 0.0 && board.pointer.w > 0.001) {
    let at = vec2f(board.pointer.x * aspect, board.pointer.y);
    let dist = length(p - at);
    let ring = sin(dist * 70.0 - t * 7.0) * 0.5 + 0.5;
    let fade = exp(-dist * 9.0) * board.pointer.w;
    col = mix(col, white, ring * ring * fade * 0.6);
  }
  return col;
}`.$uses({ board, caustic, segment, stroke, foam });

  // --- 1. Cycling ---------------------------------------------------------
  const ride = tgpu.fn([d.vec2f, d.vec4f], d.vec3f)`(uv, info) {
  let aspect = info.x;
  let t = info.y;
  let e = info.z;
  let hpx = info.w;
  let p = vec2f(uv.x * aspect, uv.y);
  let aa = 1.5 / hpx;
  let white = foam();
  let dark = ink();

  var col = mix(mix(board.clay.rgb, board.world.rgb, 0.25), board.world.rgb, uv.y);
  let sun = length(p - vec2f(aspect * 0.76, 0.3));
  col = mix(col, mix(board.signal.rgb, board.clay.rgb, 0.3), 1.0 - smoothstep(0.12 - aa, 0.12 + aa, sun));

  let x1 = p.x + t * 0.05;
  let h1 = 0.56 + 0.07 * sin(x1 * 4.0) + 0.03 * sin(x1 * 11.0 + 1.3);
  col = mix(col, mix(board.world.rgb, board.shade.rgb, 0.3), smoothstep(h1 - aa, h1 + aa, p.y));
  let x2 = p.x + t * 0.14;
  let h2 = 0.68 + 0.05 * sin(x2 * 6.0 + 2.0) + 0.02 * sin(x2 * 17.0);
  col = mix(col, mix(board.world.rgb, board.shade.rgb, 0.55), smoothstep(h2 - aa, h2 + aa, p.y));

  // Road with dashes rushing past.
  let road = 0.8;
  col = mix(col, mix(board.clay.rgb, board.shade.rgb, 0.18), smoothstep(road - aa, road + aa, p.y));
  let dash = step(0.5, fract((p.x + t * 0.55) * 3.0));
  col = mix(col, white, dash * stroke(abs(p.y - 0.9), 3.0, hpx));

  // Speed lines behind the bike, stronger on hover.
  let lane = floor(p.y * 26.0);
  let streak = step(0.82, hash(vec2f(lane, 3.0))) *
    step(0.62, fract(p.x * 0.8 + t * (1.2 + hash(vec2f(lane, 9.0))) )) *
    step(p.y, road) * step(0.25, p.y);
  col = mix(col, white, streak * (0.25 + e * 0.45) * stroke(abs(fract(p.y * 26.0) - 0.5) / 26.0, 2.0, hpx));

  // The bike.
  let r = 0.12;
  let bob = sin(t * 9.0) * 0.003;
  let cx = aspect * 0.42;
  let rear = vec2f(cx - 0.17, road - r + bob);
  let front = vec2f(cx + 0.17, road - r + bob);
  let crank = vec2f(cx - 0.02, road - r + 0.01 + bob);
  let seat = vec2f(cx - 0.07, road - r - 0.17 + bob);
  let bars = vec2f(cx + 0.12, road - r - 0.19 + bob);
  let spin = t * 7.0;

  var wheel = 0.0;
  for (var w = 0; w < 2; w++) {
    let c = select(rear, front, w == 1);
    let dv = p - c;
    let rad = length(dv);
    wheel = max(wheel, stroke(abs(rad - r), 3.5, hpx));
    let a = atan2(dv.y, dv.x) + spin;
    let sector = 1.0471976;
    let off = a - round(a / sector) * sector;
    wheel = max(wheel, stroke(rad * abs(sin(off)), 1.2, hpx) * step(rad, r) * 0.6);
    wheel = max(wheel, 1.0 - smoothstep(0.012, 0.012 + aa, rad));
  }
  var tubes = segment(p, rear, crank);
  tubes = min(tubes, segment(p, crank, seat));
  tubes = min(tubes, segment(p, seat, rear));
  tubes = min(tubes, segment(p, seat + vec2f(0.03, 0.0), bars - vec2f(0.02, -0.03)));
  tubes = min(tubes, segment(p, crank, bars - vec2f(0.02, -0.03)));
  tubes = min(tubes, segment(p, bars - vec2f(0.02, -0.03), front));
  col = mix(col, dark, wheel);
  col = mix(col, board.accent.rgb, stroke(tubes, 4.0, hpx));
  col = mix(col, board.signal.rgb, stroke(segment(p, seat - vec2f(0.035, 0.0), seat + vec2f(0.03, 0.0)), 5.0, hpx));
  col = mix(col, board.signal.rgb, stroke(segment(p, bars, bars + vec2f(0.035, 0.01)), 4.0, hpx));
  let pedal = crank + vec2f(cos(spin * 0.5), sin(spin * 0.5)) * 0.035;
  col = mix(col, dark, stroke(segment(p, crank, pedal), 3.0, hpx));
  return col;
}`.$uses({ board, hash, segment, stroke, foam, ink });

  // --- 2. Story games (pixel art) -----------------------------------------
  const play = tgpu.fn([d.vec2f, d.vec4f], d.vec3f)`(uv, info) {
  let aspect = info.x;
  let t = info.y;
  let e = info.z;
  let hpx = info.w;
  let rows = max(floor(hpx / (5.0 * board.size.z)), 24.0);
  let grid = vec2f(rows * aspect, rows);
  let cell = floor(uv * grid);
  let q = (cell + vec2f(0.5)) / grid;
  let p = vec2f(q.x * aspect, q.y);

  let night = mix(board.accent.rgb, vec3f(0.02, 0.02, 0.08), 0.62);
  let dusk = mix(board.accent.rgb, board.signal.rgb, 0.45);
  var col = mix(night, dusk, smoothstep(0.1, 0.85, q.y));

  let h = hash(cell);
  let twinkle = 0.5 + 0.5 * sin(t * 3.0 + h * 60.0);
  col = mix(col, vec3f(1.0), step(0.972, h) * step(q.y, 0.55) * twinkle);

  let moon = length(p - vec2f(aspect * 0.24, 0.24));
  let bite = length(p - vec2f(aspect * 0.24 + 0.04, 0.21));
  col = mix(col, vec3f(1.0, 0.96, 0.86), step(moon, 0.085) * step(0.075, bite));

  let far = 0.5 + 0.2 * abs(fract((p.x + t * 0.015) * 1.4) - 0.5) * 2.0;
  col = mix(col, mix(board.accent.rgb, vec3f(0.0), 0.45), step(far, q.y));
  let near = 0.66 + 0.14 * abs(fract((p.x + t * 0.05) * 2.2 + 0.3) - 0.5) * 2.0;
  col = mix(col, mix(board.accent.rgb, vec3f(0.0), 0.7), step(near, q.y));
  let ground = step(0.86, q.y);
  let brick = step(0.5, fract(cell.x * 0.25 + floor(cell.y * 0.5) * 0.5));
  col = mix(col, mix(vec3f(0.05, 0.05, 0.12), board.accent.rgb, 0.12 + brick * 0.08), ground);

  // The save crystal, floating and pulsing; brighter on hover.
  let c = vec2f(aspect * 0.66, 0.5 + 0.035 * sin(t * 2.2));
  let dv = abs(p - c);
  let gem = dv.x / 0.075 + dv.y / 0.125;
  let throb = 0.5 + 0.5 * sin(t * 4.0);
  let halo = exp(-max(gem - 1.0, 0.0) * 2.2) * (0.35 + 0.35 * throb + e * 0.4);
  col = mix(col, board.signal.rgb, clamp(halo, 0.0, 1.0) * step(1.0, gem) * 0.6);
  let face = select(board.signal.rgb, mix(board.signal.rgb, vec3f(1.0), 0.55), p.x < c.x);
  col = mix(col, face, step(gem, 1.0));
  // Sparks rising from it.
  let rise = fract(t * 0.35 + h);
  let spark = step(0.985, hash(cell + vec2f(floor(t * 2.0), 0.0))) *
    step(abs(p.x - c.x), 0.12) * step(q.y, c.y) * step(c.y - 0.3, q.y);
  col = mix(col, vec3f(1.0), spark * (1.0 - rise * 0.5));
  return col;
}`.$uses({ board, hash });

  // --- 3. HIIT --------------------------------------------------------------
  const train = tgpu.fn([d.vec2f, d.vec4f], d.vec3f)`(uv, info) {
  let aspect = info.x;
  let t = info.y;
  let e = info.z;
  let hpx = info.w;
  let p = vec2f(uv.x * aspect, uv.y);
  let tau = 6.28318;
  let white = foam();
  let dark = ink();

  // A round is 2.4s of work and 1.2s of rest; eight rounds, then again.
  let roundLen = 3.6;
  let ph = t % roundLen;
  let working = ph < 2.4;
  let progress = select((ph - 2.4) / 1.2, ph / 2.4, working);
  let roundNo = floor(t / roundLen) % 9.0;
  let hue = select(board.accent.rgb, board.signal.rgb, working);

  let center = vec2f(aspect * 0.5, 0.45);
  let dv = p - center;
  let dist = length(dv);
  let radius = 0.3;

  var col = mix(board.world.rgb, hue, 0.1 + 0.05 * (1.0 - dist));

  // Energy burst on every rep while working.
  let rep = fract(t * 1.25);
  let burst = select(0.0, 1.0, working) * (1.0 - rep);
  col = mix(col, hue, stroke(abs(dist - radius - rep * 0.12), 3.0, hpx) * burst * (0.35 + e * 0.35));

  // Timer ring: track, then the arc sweeping clockwise from twelve.
  let angle = fract(atan2(dv.x, -dv.y) / tau + 1.0);
  let band = stroke(abs(dist - radius), 12.0, hpx);
  col = mix(col, mix(board.world.rgb, board.shade.rgb, 0.35), band * 0.45);
  col = mix(col, hue, band * step(angle, progress));
  let tip = center + vec2f(sin(progress * tau), -cos(progress * tau)) * radius;
  col = mix(col, white, stroke(length(p - tip), 8.0, hpx));
  col = mix(col, hue, stroke(length(p - tip), 4.0, hpx));

  // Kettlebell swinging up on each rep, resting between rounds.
  let swing = select(0.0, abs(sin(t * 3.14159 * 1.25)), working);
  let lift = swing * 0.06;
  let squash = 1.0 + (1.0 - swing) * select(0.0, 0.06, working);
  let bell = center + vec2f(0.0, 0.05 - lift);
  let bq = (p - bell) * vec2f(1.0 / squash, squash);
  // Round body with a flat base, and a wide handle arch over it.
  let bodyD = max(length(bq) - 0.112, bq.y - 0.088);
  let hb = bq - vec2f(0.0, -0.1);
  let qd = abs(hb) - vec2f(0.082, 0.052) + vec2f(0.045);
  let boxD = length(max(qd, vec2f(0.0))) + min(max(qd.x, qd.y), 0.0) - 0.045;
  let handle = stroke(abs(boxD), 10.0, hpx) * step(bq.y, -0.07);
  let fill = 1.0 - smoothstep(-0.75 / hpx, 0.75 / hpx, bodyD);
  col = mix(col, dark, max(fill, handle));
  let shine = stroke(abs(length(bq) - 0.075), 4.0, hpx) *
    step(bq.x, -0.02) * step(bq.y, 0.0) * fill;
  col = mix(col, white, shine * 0.55);
  // Shadow on the floor, smaller when the bell is up.
  let floorY = center.y + 0.05 + 0.1;
  let shadowD = length((p - vec2f(center.x, floorY)) * vec2f(1.0, 5.0));
  col = mix(col, dark, (1.0 - smoothstep(0.06 - lift * 0.4, 0.1 - lift * 0.4, shadowD)) * 0.18 * (1.0 - fill));

  // Round dots underneath: done, current (pulsing), still to go.
  for (var i = 0; i < 8; i++) {
    let x = aspect * 0.5 + (f32(i) - 3.5) * 0.06;
    let dotD = length(p - vec2f(x, 0.88));
    let done = f32(i) < roundNo;
    let now = f32(i) == roundNo;
    let size = select(select(5.0, 7.0, done), 7.0 + 2.0 * sin(t * 6.0), now);
    let tone = select(select(mix(board.world.rgb, board.shade.rgb, 0.4), board.signal.rgb, done), hue, now);
    col = mix(col, tone, stroke(dotD, size, hpx));
  }
  return col;
}`.$uses({ board, stroke, foam, ink });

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
  let px = in.pos.xy;
  let radius = board.size.w;
  for (var i = 0; i < 4; i++) {
    let r = board.rects[i];
    if (r.z <= 0.0) { continue; }
    let local = px - r.xy;
    if (local.x < -1.0 || local.y < -1.0 || local.x > r.z + 1.0 || local.y > r.w + 1.0) { continue; }
    let half = r.zw * 0.5;
    let q = abs(local - half) - half + vec2f(radius);
    let edge = length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - radius;
    let mask = clamp(0.5 - edge, 0.0, 1.0);
    if (mask <= 0.0) { continue; }
    let uv = local / r.zw;
    let info = vec4f(r.z / r.w, board.clock[i], board.energy[i], r.w);
    var col = vec3f(0.0);
    if (i == 0) {
      col = swim(uv, info);
    } else if (i == 1) {
      col = ride(uv, info);
    } else if (i == 2) {
      col = play(uv, info);
    } else {
      col = train(uv, info);
    }
    return vec4f(col * mask, mask);
  }
  return vec4f(0.0);
}`
    )
    .$uses({ board, swim, ride, play, train });

  const pipeline = root.createRenderPipeline({
    vertex,
    fragment,
    targets: { format },
  });
  await pipeline.initAsync();

  // --- State --------------------------------------------------------------
  let palette = options.palette;
  const radiusCss = options.radius ?? 18;
  let pointer: { index: number; u: number; v: number } | null = null;
  let pointerStrength = 0;
  let hover = -1;
  const energy = [0, 0, 0, 0];
  // Staggered so the windows never pulse in sync.
  const clock = [3, 11, 7, 1.5];

  let dpr = 1;
  // Quality ladder the governor walks: resolution scale and frame rate.
  // It never stops the loop (the windows always play); it only gets
  // cheaper, and climbs back when frames are on time again.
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

  /** Uniforms for window `index`: its rect fills its own canvas. */
  const write = (index: number, canvas: HTMLCanvasElement) => {
    floats[0] = canvas.width;
    floats[1] = canvas.height;
    floats[2] = ratio;
    floats[3] = radiusCss * ratio;
    for (let i = 0; i < HOBBY_WINDOWS; i++) {
      const o = 4 + i * 4;
      const own = i === index;
      floats[o] = 0;
      floats[o + 1] = 0;
      floats[o + 2] = own ? canvas.width : 0;
      floats[o + 3] = own ? canvas.height : 0;
      floats[20 + i] = energy[i]!;
      floats[24 + i] = clock[i]!;
    }
    floats[28] = pointer?.u ?? 0;
    floats[29] = pointer?.v ?? 0;
    floats[30] = pointer ? pointer.index : -1;
    floats[31] = pointerStrength;
    const put = (offset: number, rgb: Rgb) => {
      floats[offset] = rgb[0];
      floats[offset + 1] = rgb[1];
      floats[offset + 2] = rgb[2];
      floats[offset + 3] = 1;
    };
    put(32, palette.world);
    put(36, palette.clay);
    put(40, palette.shade);
    put(44, palette.accent);
    put(48, palette.signal);
    boardBuffer.write(floats.buffer);
  };

  let resolveFirstFrame: () => void = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    resolveFirstFrame = resolve;
  });
  let drewFirst = false;

  const draw = () => {
    let drew = false;
    views.forEach((view, index) => {
      if (!view.visible || view.width < 2 || view.height < 2) return;
      // Queue order keeps each write paired with the pass submitted after it.
      write(index, view.canvas);
      const encoder = root.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: view.context,
            clearValue: [0, 0, 0, 0],
            loadOp: "clear",
            storeOp: "store",
          },
        ],
      });
      pipeline.with(pass).draw(3);
      pass.end();
      encoder.submit();
      drew = true;
    });
    if (drew && !drewFirst) {
      drewFirst = true;
      root.device.queue
        .onSubmittedWorkDone()
        .then(resolveFirstFrame, resolveFirstFrame);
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
      if (tier > 0) setTier(tier - 1);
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

    for (let i = 0; i < HOBBY_WINDOWS; i++) {
      const goal = i === hover ? 1 : 0;
      energy[i] = energy[i]! + (goal - energy[i]!) * (1 - Math.exp(-dt * 6));
      clock[i] = clock[i]! + dt * (1 + energy[i]! * 1.6);
    }
    const goal = pointer ? 1 : 0;
    pointerStrength += (goal - pointerStrength) * (1 - Math.exp(-dt * 5));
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
      if (!running) draw();
    },
    setVisible(index, visible) {
      const view = views[index];
      if (!view || view.visible === visible) return;
      view.visible = visible;
      if (visible && !running) draw();
    },
    setPointer(point) {
      pointer = point;
    },
    setHover(index) {
      hover = index;
      // A still (reduced-motion) scene answers a hover with one frame.
      if (!running && !destroyed) {
        energy.fill(0);
        if (index >= 0) energy[index] = 1;
        draw();
      }
    },
    setPalette(next) {
      palette = next;
      if (!running) draw();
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
