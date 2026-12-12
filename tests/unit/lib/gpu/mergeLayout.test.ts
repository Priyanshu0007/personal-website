import { describe, it, expect } from "vitest";
import {
  MAX_BRANCHES,
  MAX_LANES,
  YOU_Y,
  branchPath,
  branchY,
  buildMergeGraph,
  splitRepo,
} from "@/lib/gpu/mergeLayout";
import type { OpenSourceMerge } from "@/types";

const merge = (
  repo: string,
  mergedAt: string,
  openedAt: string | null = null
): OpenSourceMerge => ({ repo, openedAt, mergedAt });

const INPUT = {
  repos: [
    { repo: "acme/widgets", merged: 3 },
    { repo: "other/lib", merged: 1 },
  ],
  timeline: [
    merge("acme/widgets", "2026-01-10T00:00:00Z", "2026-01-01T00:00:00Z"),
    merge("other/lib", "2026-02-01T00:00:00Z"),
    merge("acme/widgets", "2026-03-01T00:00:00Z", "2026-02-20T00:00:00Z"),
    merge("acme/widgets", "2026-04-01T00:00:00Z"),
  ],
  asOf: "2026-06-01T00:00:00Z",
};

describe("buildMergeGraph", () => {
  it("gives each repository a trunk, most merged on top", () => {
    const graph = buildMergeGraph(INPUT)!;
    expect(graph.lanes.map((lane) => lane.repo)).toEqual([
      "acme/widgets",
      "other/lib",
    ]);
    expect(graph.lanes[0]).toMatchObject({
      owner: "acme",
      name: "widgets",
      merged: 3,
    });
    const [top, next] = graph.lanes;
    expect(top!.y).toBeLessThan(next!.y);
    expect(next!.y).toBeLessThan(graph.youY);
    expect(graph.youY).toBe(YOU_Y);
  });

  it("draws one curve per merge, in date order, inside the plot", () => {
    const graph = buildMergeGraph(INPUT)!;
    expect(graph.branches.map((b) => [b.repo, b.lane])).toEqual([
      ["acme/widgets", 0],
      ["other/lib", 1],
      ["acme/widgets", 0],
      ["acme/widgets", 0],
    ]);
    let last = -1;
    for (const branch of graph.branches) {
      expect(branch.x0).toBeGreaterThanOrEqual(0);
      expect(branch.x0).toBeLessThan(branch.x1);
      expect(branch.x1).toBeLessThanOrEqual(1);
      expect(branch.x1).toBeGreaterThan(last);
      last = branch.x1;
    }
  });

  it("spans the axis from the first opened PR to when it was read", () => {
    const graph = buildMergeGraph(INPUT)!;
    expect(graph.from).toBe("2026-01-01T00:00:00.000Z");
    expect(graph.to).toBe("2026-06-01T00:00:00.000Z");
  });

  it("keeps the busiest repositories and the newest merges only", () => {
    const repos = Array.from({ length: MAX_LANES + 2 }, (_, i) => ({
      repo: `org/r${i}`,
      merged: 100 - i,
    }));
    const timeline = Array.from({ length: MAX_BRANCHES + 10 }, (_, i) =>
      merge(
        `org/r${i % (MAX_LANES + 2)}`,
        new Date(Date.UTC(2025, 0, 1 + i)).toISOString()
      )
    );
    const graph = buildMergeGraph({
      repos,
      timeline,
      asOf: "2026-01-01T00:00:00Z",
    })!;
    expect(graph.lanes).toHaveLength(MAX_LANES);
    expect(graph.branches.length).toBeLessThanOrEqual(MAX_BRANCHES);
    expect(graph.branches.every((b) => b.lane < MAX_LANES)).toBe(true);
    // The oldest merges are the ones left out.
    expect(graph.branches.at(-1)?.mergedAt).toBe(timeline.at(-1)?.mergedAt);
  });

  it("returns null when nothing was merged", () => {
    expect(buildMergeGraph({ ...INPUT, repos: [] })).toBeNull();
  });
});

describe("branch geometry", () => {
  it("runs from the owner's line to its trunk", () => {
    const graph = buildMergeGraph(INPUT)!;
    const branch = graph.branches[0]!;
    expect(branchY(graph, branch, branch.x0)).toBeCloseTo(graph.youY);
    expect(branchY(graph, branch, branch.x1)).toBeCloseTo(graph.lanes[0]!.y);
    expect(branchPath(graph, branch, 1000, 400)).toMatch(
      /^M[\d. ]+(L[\d. ]+)+$/
    );
  });

  it("splits owner and name", () => {
    expect(splitRepo("callstack/react-native-paper")).toEqual([
      "callstack",
      "react-native-paper",
    ]);
    expect(splitRepo("solo")).toEqual(["", "solo"]);
  });
});
