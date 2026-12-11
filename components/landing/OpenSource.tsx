"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ArrowUpRight, GitMerge } from "lucide-react";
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

/** "callstack/react-native-paper" → ["callstack", "react-native-paper"] */
const splitRepo = (repo: string): [string, string] => {
  const [owner = "", name = repo] = repo.split("/");
  return [owner, name];
};

interface OpenSourceProps {
  data: OpenSourceData;
  githubUrl: string;
}

/**
 * Open-source contributions: totals, the repositories they landed in and the
 * latest merged pull requests. Nothing here is hard-coded: the numbers come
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
        setState({ status: "ready", stats: body });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  const stats = state.status === "ready" ? state.stats : null;
  const top = stats?.repos[0]?.merged ?? 1;
  const totals = [
    { label: "Merged pull requests", value: stats?.mergedPrs },
    { label: "Pull requests opened", value: stats?.openedPrs },
    { label: "Projects contributed to", value: stats?.repos.length },
  ];

  return (
    <section
      id="open-source"
      className="section"
      aria-labelledby="open-source-title"
      aria-busy={state.status === "loading"}
    >
      <div className="container grid gap-14 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
        <div className="flex flex-col" data-reveal="">
          <p className="eyebrow">{data.eyebrow}</p>
          <h2 id="open-source-title" className="display-md mt-4 max-w-[12ch]">
            {data.heading}
          </h2>
          <p className="text-text-secondary mt-6 max-w-[40ch] text-lg">
            {data.subheading}
          </p>
          {state.status !== "error" && (
            <dl className="border-line mt-12 grid grid-cols-3 gap-4 border-t pt-8">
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
          <a
            id="open-source-profile"
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost mt-10 self-start"
          >
            See everything on GitHub
            <ArrowUpRight aria-hidden="true" className="btn-icon" />
          </a>
        </div>

        {state.status === "error" ? (
          <div className="border-border bg-surface self-start rounded-[24px] border p-8">
            <p role="status" className="text-text text-lg font-medium">
              GitHub didn&apos;t answer just now.
            </p>
            <p className="text-text-secondary mt-2">
              The full list of pull requests is on my GitHub profile.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-12">
            <div>
              <h3 className="eyebrow">Merged into</h3>
              <ul className="mt-5 flex flex-col gap-3">
                {stats
                  ? stats.repos.slice(0, 5).map((repo, i) => {
                      const [owner, name] = splitRepo(repo.repo);
                      return (
                        <li
                          key={repo.repo}
                          className="repo-row"
                          data-reveal=""
                          style={{ "--reveal-i": i } as CSSProperties}
                        >
                          <a
                            href={`https://github.com/${repo.repo}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-baseline justify-between gap-4"
                          >
                            <span className="min-w-0 truncate">
                              <span className="text-text-muted">{owner}/</span>
                              <span className="text-text font-semibold">
                                {name}
                              </span>
                            </span>
                            <span className="text-text font-mono text-sm">
                              {repo.merged}
                              <span className="sr-only"> merged</span>
                            </span>
                          </a>
                          <span
                            className="repo-bar"
                            aria-hidden="true"
                            style={
                              {
                                "--share": `${Math.max(6, (repo.merged / top) * 100)}%`,
                              } as CSSProperties
                            }
                          />
                        </li>
                      );
                    })
                  : [0, 1, 2, 3].map((i) => (
                      <li key={i} aria-hidden="true" className="repo-row">
                        <span className="skeleton-block h-5 w-1/2" />
                        <span className="repo-bar" />
                      </li>
                    ))}
              </ul>
            </div>

            <div>
              <h3 className="eyebrow">Latest merges</h3>
              <ul className="border-line mt-5 border-t">
                {stats
                  ? stats.recent.map((pr, i) => (
                      <li
                        key={pr.url}
                        className="border-line border-b"
                        data-reveal=""
                        style={{ "--reveal-i": i } as CSSProperties}
                      >
                        <a
                          href={pr.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pr-row group"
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
                    ))
                  : [0, 1, 2].map((i) => (
                      <li
                        key={i}
                        aria-hidden="true"
                        className="border-line border-b py-4"
                      >
                        <span className="skeleton-block h-5 w-4/5" />
                        <span className="skeleton-block mt-2 h-3 w-1/3" />
                      </li>
                    ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
