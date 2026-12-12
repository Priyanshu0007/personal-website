import { NextResponse } from "next/server";
import { getPersonalData } from "@/lib/data";
import {
  EXCLUDED_REPOS,
  githubLogin,
  isExcludedRepo,
  repoOf,
  searchIssues,
} from "@/lib/github";
import type { OpenSourceStats } from "@/types";

/** How many of the latest merged pull requests the landing page lists. */
const RECENT_LIMIT = 6;
/** GitHub's largest page; enough to count merges per repository. */
const PAGE_SIZE = 100;

/**
 * Open-source stats for the landing page, read live from GitHub.
 *
 * What counts: pull requests the owner (the GitHub profile in
 * data/personal.json) opened in repositories they don't own. Merged ones
 * are counted per repository and the newest are listed; the opened total
 * includes the ones still open or closed without merging. `timeline` holds
 * every merged PR (opened and merged dates) for the landing's merge graph.
 * Repositories on EXCLUDED_REPOS (lib/github.ts) are left out of every
 * number and list.
 *
 * GitHub answers are cached for a day (see GITHUB_REVALIDATE); when GitHub
 * can't be reached the route answers 502 and the section says so.
 */
export async function GET() {
  const login = githubLogin(getPersonalData().socials.github);
  if (!login) {
    return NextResponse.json(
      { error: "No GitHub profile is configured" },
      { status: 500 }
    );
  }

  const skip = EXCLUDED_REPOS.map((repo) => ` -repo:${repo}`).join("");
  const external = `author:${login} type:pr -user:${login}${skip}`;
  try {
    const [merged, opened] = await Promise.all([
      searchIssues(`${external} is:merged`, PAGE_SIZE),
      searchIssues(external, 1),
    ]);

    // Belt and braces: drop excluded repositories even if search kept them.
    const items = merged.items.filter(
      (item) => !isExcludedRepo(repoOf(item.repository_url))
    );
    const dropped = merged.items.length - items.length;

    const counts = new Map<string, number>();
    for (const item of items) {
      const repo = repoOf(item.repository_url);
      counts.set(repo, (counts.get(repo) ?? 0) + 1);
    }

    const stats: OpenSourceStats = {
      login,
      mergedPrs: Math.max(0, merged.total_count - dropped),
      openedPrs: opened.total_count,
      repos: [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([repo, count]) => ({ repo, merged: count })),
      recent: items
        .flatMap((item) =>
          item.closed_at
            ? [
                {
                  title: item.title,
                  repo: repoOf(item.repository_url),
                  url: item.html_url,
                  mergedAt: item.closed_at,
                },
              ]
            : []
        )
        .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt))
        .slice(0, RECENT_LIMIT),
      timeline: items
        .flatMap((item) =>
          item.closed_at
            ? [
                {
                  repo: repoOf(item.repository_url),
                  openedAt: item.created_at ?? null,
                  mergedAt: item.closed_at,
                },
              ]
            : []
        )
        .sort((a, b) => a.mergedAt.localeCompare(b.mergedAt)),
      asOf: new Date().toISOString(),
    };

    return NextResponse.json(stats, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("Error reading GitHub stats:", error);
    return NextResponse.json(
      { error: "GitHub could not be reached" },
      { status: 502 }
    );
  }
}
