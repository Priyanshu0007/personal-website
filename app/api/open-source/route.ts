import { NextResponse } from "next/server";
import { getPersonalData } from "@/lib/data";
import { githubLogin, repoOf, searchIssues } from "@/lib/github";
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
 * includes the ones still open or closed without merging.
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

  const external = `author:${login} type:pr -user:${login}`;
  try {
    const [merged, opened] = await Promise.all([
      searchIssues(`${external} is:merged`, PAGE_SIZE),
      searchIssues(external, 1),
    ]);

    const counts = new Map<string, number>();
    for (const item of merged.items) {
      const repo = repoOf(item.repository_url);
      counts.set(repo, (counts.get(repo) ?? 0) + 1);
    }

    const stats: OpenSourceStats = {
      login,
      mergedPrs: merged.total_count,
      openedPrs: opened.total_count,
      repos: [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([repo, count]) => ({ repo, merged: count })),
      recent: merged.items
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
