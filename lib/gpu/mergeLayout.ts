/**
 * The open-source merge graph, laid out once from the API's numbers and
 * shared by the WebGPU scene (`mergeScene.ts`) and the SVG still that the
 * section shows without WebGPU and under reduced motion.
 *
 * It reads like `git log --graph`: one horizontal trunk per repository (the
 * project's main branch), the owner's own line along the bottom, and one
 * curve per merged pull request that leaves the owner's line when the PR
 * was opened and lands on its repository's trunk when it was merged. Time
 * runs left to right.
 *
 * Every coordinate is a 0..1 fraction of the plot (x across, y down), so
 * the same graph fits any canvas or SVG size. Pure: safe on the server.
 */
import type { OpenSourceMerge, OpenSourceRepo } from "@/types";

/** Trunks drawn: the repositories with the most merges. */
export const MAX_LANES = 5;
/** Curves drawn: the newest merges into those repositories. */
export const MAX_BRANCHES = 64;

/** Where the owner's own line runs. */
export const YOU_Y = 0.88;
const LANE_TOP = 0.12;
const LANE_BOTTOM = 0.66;
/** Merges land between these x positions; the trunks run on to the edge. */
const MERGE_LEFT = 0.1;
const MERGE_RIGHT = 0.9;
/** Shortest and longest curve, so a one-day PR still reads as a curve. */
const MIN_SPAN = 0.06;
const MAX_SPAN = 0.2;
/** Share of a merge's x that comes from its date (the rest from its rank). */
const TIME_WEIGHT = 0.45;

const DAY_MS = 86_400_000;

export interface MergeLane {
  /** owner/name */
  repo: string;
  owner: string;
  name: string;
  /** Merged PRs in this repository (all of them, not just the drawn ones). */
  merged: number;
  /** Height of its trunk, 0 (top) to 1 (bottom). */
  y: number;
}

export interface MergeBranch {
  /** Index into `lanes`. */
  lane: number;
  /** Where it leaves the owner's line (opened). */
  x0: number;
  /** Where it lands on the trunk (merged). */
  x1: number;
  repo: string;
  mergedAt: string;
}

export interface MergeGraph {
  lanes: MergeLane[];
  /** Oldest merge first. */
  branches: MergeBranch[];
  youY: number;
  /** ISO dates at the left and right edge of the time axis. */
  from: string;
  to: string;
}

export interface MergeGraphInput {
  repos: OpenSourceRepo[];
  timeline: OpenSourceMerge[];
  /** When the numbers were read: the right edge of the time axis. */
  asOf: string;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const time = (iso: string | null | undefined) => {
  if (!iso) return Number.NaN;
  return new Date(iso).getTime();
};

/** "callstack/react-native-paper" → ["callstack", "react-native-paper"] */
export const splitRepo = (repo: string): [string, string] => {
  const slash = repo.indexOf("/");
  return slash < 0 ? ["", repo] : [repo.slice(0, slash), repo.slice(slash + 1)];
};

/** The graph for these numbers, or null when there is nothing to draw. */
export function buildMergeGraph(input: MergeGraphInput): MergeGraph | null {
  const top = input.repos.filter((repo) => repo.merged > 0).slice(0, MAX_LANES);
  if (top.length === 0) return null;

  const lanes: MergeLane[] = top.map((repo, i) => {
    const [owner, name] = splitRepo(repo.repo);
    return {
      repo: repo.repo,
      owner,
      name,
      merged: repo.merged,
      y:
        top.length === 1
          ? (LANE_TOP + LANE_BOTTOM) / 2
          : LANE_TOP + (i * (LANE_BOTTOM - LANE_TOP)) / (top.length - 1),
    };
  });
  const laneOf = new Map(lanes.map((lane, i) => [lane.repo, i]));

  const merges = input.timeline
    .filter(
      (merge) => laneOf.has(merge.repo) && !Number.isNaN(time(merge.mergedAt))
    )
    .sort((a, b) => time(a.mergedAt) - time(b.mergedAt))
    .slice(-MAX_BRANCHES);

  const asOf = time(input.asOf);
  const starts = merges.map((merge) => {
    const opened = time(merge.openedAt);
    const merged = time(merge.mergedAt);
    return Number.isNaN(opened) ? merged : Math.min(opened, merged);
  });
  const last = merges.length ? time(merges[merges.length - 1]!.mergedAt) : asOf;
  const end = Math.max(Number.isNaN(asOf) ? last : asOf, last);
  const start = starts.length ? Math.min(...starts) : end - 30 * DAY_MS;
  const span = Math.max(end - start, DAY_MS);

  const branches = merges.map((merge, i): MergeBranch => {
    const merged = time(merge.mergedAt);
    const opened = starts[i]!;
    const rank = (i + 0.5) / merges.length;
    const byDate = (merged - start) / span;
    const x1 =
      MERGE_LEFT +
      (MERGE_RIGHT - MERGE_LEFT) *
        (TIME_WEIGHT * byDate + (1 - TIME_WEIGHT) * rank);
    // How long it stayed open, shown as width (on a gentler scale).
    const open = clamp(
      MIN_SPAN + ((merged - opened) / span) * 0.5,
      MIN_SPAN,
      MAX_SPAN
    );
    return {
      lane: laneOf.get(merge.repo)!,
      x0: Math.max(0.02, x1 - open),
      x1,
      repo: merge.repo,
      mergedAt: merge.mergedAt,
    };
  });

  return {
    lanes,
    branches,
    youY: YOU_Y,
    from: new Date(start).toISOString(),
    to: new Date(end).toISOString(),
  };
}

/** Smoothstep: the S the curves follow between the two lines. */
const ease = (s: number) => s * s * (3 - 2 * s);

/** Height of `branch` at x (0..1), the same curve the shader draws. */
export function branchY(graph: MergeGraph, branch: MergeBranch, x: number) {
  const laneY = graph.lanes[branch.lane]?.y ?? graph.youY;
  const s = clamp((x - branch.x0) / (branch.x1 - branch.x0), 0, 1);
  return graph.youY + (laneY - graph.youY) * ease(s);
}

/** SVG path data for `branch` in a `width` × `height` box. */
export function branchPath(
  graph: MergeGraph,
  branch: MergeBranch,
  width: number,
  height: number,
  steps = 18
): string {
  const points: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = branch.x0 + ((branch.x1 - branch.x0) * i) / steps;
    const y = branchY(graph, branch, x);
    points.push(`${(x * width).toFixed(1)} ${(y * height).toFixed(1)}`);
  }
  return `M${points.join("L")}`;
}
