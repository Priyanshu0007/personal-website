"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ArrowUpRight, GitMerge } from "lucide-react";
import MergeGraph, {
  type MergeGraphHandle,
} from "@/components/landing/MergeGraph";
import { buildMergeGraph } from "@/lib/gpu/mergeLayout";
import type {
  OpenSourceData,
  OpenSourceResponse,
  OpenSourceStats,
} from "@/types";

/** Where the section reads its numbers; the route talks to GitHub. */
export const OPEN_SOURCE_ENDPOINT = "/api/open-source";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; stats: OpenSourceStats };

const isStats = (body: OpenSourceResponse): body is OpenSourceStats =>
  "mergedPrs" in body &&
  typeof body.mergedPrs === "number" &&
  Array.isArray(body.repos) &&
  Array.isArray(body.recent);

/**
 * An answer cached before the route sent `timeline` still draws a graph:
 * from the latest merges alone.
 */
const withTimeline = (stats: OpenSourceStats): OpenSourceStats =>
  Array.isArray(stats.timeline)
    ? stats
    : {
        ...stats,
        timeline: stats.recent
          .map((pr) => ({
            repo: pr.repo,
            openedAt: null,
            mergedAt: pr.mergedAt,
          }))
          .sort((a, b) => a.mergedAt.localeCompare(b.mergedAt)),
      };

const formatDate = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
};

interface OpenSourceProps {
  data: OpenSourceData;
  githubUrl: string;
}

/**
 * Open-source contributions: totals, a merge graph of the repositories they
 * landed in (`MergeGraph`) and the latest merged pull requests, which point
 * at their curve on the graph. Nothing here is hard-coded: the numbers come
 * from GET /api/open-source, which reads GitHub and decides what to show.
 */
export default function OpenSource({ data, githubUrl }: OpenSourceProps) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch(OPEN_SOURCE_ENDPOINT, { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as OpenSourceResponse;
        if (!res.ok || !isStats(body)) throw new Error("No stats");
        setState({ status: "ready", stats: withTimeline(body) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  const stats = state.status === "ready" ? state.stats : null;
  const graph = useMemo(() => (stats ? buildMergeGraph(stats) : null), [stats]);
  const graphRef = useRef<MergeGraphHandle>(null);
  const totals = [
    { label: "Merged pull requests", value: stats?.mergedPrs },
    { label: "Pull requests opened", value: stats?.openedPrs },
    { label: "Projects contributed to", value: stats?.repos.length },
  ];

  /** The graph's lane and curve for a PR in the list, -1 when not drawn. */
  const spotOf = (repo: string, mergedAt: string): [number, number] => {
    if (!graph) return [-1, -1];
    const lane = graph.lanes.findIndex((l) => l.repo === repo);
    const branch = graph.branches.findIndex(
      (b) => b.repo === repo && b.mergedAt === mergedAt
    );
    return [lane, lane < 0 ? -1 : branch];
  };

  return (
    <section
      id="open-source"
      className="section"
      aria-labelledby="open-source-title"
      aria-busy={state.status === "loading"}
    >
      <div className="container">
        <div className="grid items-end gap-10 lg:grid-cols-[1fr_auto] lg:gap-16">
          <div data-reveal="">
            <p className="eyebrow">{data.eyebrow}</p>
            <h2 id="open-source-title" className="display-md mt-4 max-w-[12ch]">
              {data.heading}
            </h2>
            <p className="text-text-secondary mt-6 max-w-[40ch] text-lg">
              {data.subheading}
            </p>
          </div>
          {state.status !== "error" && (
            <dl className="os-totals" data-reveal="">
              {totals.map((total) => (
                <div
                  key={total.label}
                  className="flex flex-col-reverse justify-end gap-2"
                >
                  <dt className="text-text-muted font-mono text-[0.6875rem] leading-snug tracking-[0.08em] uppercase">
                    {total.label}
                  </dt>
                  <dd className="stat-number">
                    {total.value ?? (
                      <span className="skeleton-block h-[0.9em] w-[1.6em]">
                        <span className="sr-only">Loading</span>
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {state.status === "error" ? (
          <div className="border-border bg-surface mt-12 rounded-[24px] border p-8">
            <p role="status" className="text-text text-lg font-medium">
              GitHub didn&apos;t answer just now.
            </p>
            <p className="text-text-secondary mt-2">
              The full list of pull requests is on my GitHub profile.
            </p>
          </div>
        ) : stats && graph ? (
          <MergeGraph
            ref={graphRef}
            graph={graph}
            login={stats.login}
            asOf={stats.asOf}
            hint={data.graphHint}
          />
        ) : stats ? null : (
          <div className="merge-panel merge-skeleton" aria-hidden="true">
            <span className="skeleton-block h-3 w-28" />
            <div className="merge-skeleton-lines">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} />
              ))}
            </div>
          </div>
        )}

        {state.status !== "error" && (
          <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)] lg:gap-16">
            <div className="flex flex-col items-start">
              <h3 className="eyebrow">Latest merges</h3>
              <p className="text-text-secondary mt-4 max-w-[30ch] [@media(hover:none)]:hidden">
                Point at one to find it on the graph.
              </p>
              <a
                id="open-source-profile"
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost mt-8"
              >
                See everything on GitHub
                <ArrowUpRight aria-hidden="true" className="btn-icon" />
              </a>
            </div>
            <ul className="pr-grid">
              {stats
                ? stats.recent.map((pr, i) => {
                    const [lane, branch] = spotOf(pr.repo, pr.mergedAt);
                    const show = () => graphRef.current?.focus(lane, branch);
                    const hide = () => graphRef.current?.focus(-1, -1);
                    return (
                      <li
                        key={pr.url}
                        data-reveal=""
                        style={{ "--reveal-i": i } as CSSProperties}
                      >
                        <a
                          href={pr.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pr-row group"
                          onPointerEnter={show}
                          onPointerLeave={hide}
                          onFocus={show}
                          onBlur={hide}
                        >
                          <GitMerge
                            aria-hidden="true"
                            className="text-primary mt-1 h-4 w-4 flex-none"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="text-text block leading-snug font-medium">
                              {pr.title}
                            </span>
                            <span className="text-text-muted mt-1 block font-mono text-xs">
                              {pr.repo} · {formatDate(pr.mergedAt)}
                            </span>
                          </span>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="text-text-muted h-4 w-4 flex-none transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          />
                        </a>
                      </li>
                    );
                  })
                : [0, 1, 2, 3].map((i) => (
                    <li key={i} aria-hidden="true" className="py-4">
                      <span className="skeleton-block h-5 w-4/5" />
                      <span className="skeleton-block mt-2 h-3 w-1/3" />
                    </li>
                  ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
