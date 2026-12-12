/**
 * Integration: GET /api/open-source reads GitHub's search API (stubbed at
 * fetch) through lib/github and decides what the landing page shows.
 */
import { describe, it, expect, vi } from "vitest";
import { GET } from "@/app/api/open-source/route";
import { getPersonalData } from "@/lib/data";
import { EXCLUDED_REPOS } from "@/lib/github";
import { readJson } from "@/tests/helpers/http";
import type { OpenSourceStats } from "@/types";

const login = "priyanshu0007";

const pr = (n: number, repo: string, closedAt: string | null) => ({
  title: `PR ${n}`,
  html_url: `https://github.com/${repo}/pull/${n}`,
  repository_url: `https://api.github.com/repos/${repo}`,
  closed_at: closedAt,
});

function stubGitHub(
  merged: Array<ReturnType<typeof pr> & { created_at?: string }>,
  openedTotal: number
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = decodeURIComponent(String(input));
    const body = url.includes("is:merged")
      ? { total_count: merged.length, items: merged }
      : { total_count: openedTotal, items: [] };
    return new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("GET /api/open-source", () => {
  it("searches PRs the owner opened in repositories they don't own", async () => {
    const fetchMock = stubGitHub([], 0);
    await GET();

    const queries = fetchMock.mock.calls.map(([input]) =>
      new URL(String(input)).searchParams.get("q")
    );
    expect(getPersonalData().socials.github.toLowerCase()).toContain(login);
    const skip = EXCLUDED_REPOS.map((repo) => ` -repo:${repo}`).join("");
    expect(skip).toContain("-repo:ashivliving/react-threesixty");
    expect(queries).toEqual([
      `author:${login} type:pr -user:${login}${skip} is:merged`,
      `author:${login} type:pr -user:${login}${skip}`,
    ]);
  });

  it("totals the PRs, ranks repositories and lists the newest merges", async () => {
    stubGitHub(
      [
        pr(1, "b/lib", "2026-01-01T00:00:00Z"),
        pr(2, "a/kit", "2026-03-01T00:00:00Z"),
        pr(3, "b/lib", "2026-02-01T00:00:00Z"),
        pr(4, "c/app", "2026-04-01T00:00:00Z"),
        pr(5, "a/kit", null),
        ...[6, 7, 8, 9, 10].map((n) =>
          pr(n, "d/x", `2025-0${n - 5}-01T00:00:00Z`)
        ),
      ],
      42
    );

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage");
    const body = await readJson<OpenSourceStats>(res);

    expect(body.login).toBe(login);
    expect(body.mergedPrs).toBe(10);
    expect(body.openedPrs).toBe(42);
    expect(body.repos).toEqual([
      { repo: "d/x", merged: 5 },
      { repo: "a/kit", merged: 2 },
      { repo: "b/lib", merged: 2 },
      { repo: "c/app", merged: 1 },
    ]);
    expect(body.recent.map((p) => p.title)).toEqual([
      "PR 4",
      "PR 2",
      "PR 3",
      "PR 1",
      "PR 10",
      "PR 9",
    ]);
    expect(body.recent[0]).toEqual({
      title: "PR 4",
      repo: "c/app",
      url: "https://github.com/c/app/pull/4",
      mergedAt: "2026-04-01T00:00:00Z",
    });
    expect(Number.isNaN(Date.parse(body.asOf))).toBe(false);
  });

  it("sends every merge, oldest first, with its opened date for the graph", async () => {
    stubGitHub(
      [
        {
          ...pr(1, "b/lib", "2026-02-01T00:00:00Z"),
          created_at: "2026-01-20T00:00:00Z",
        },
        pr(2, "a/kit", "2026-01-01T00:00:00Z"),
        pr(3, "a/kit", null),
      ],
      3
    );

    const body = await readJson<OpenSourceStats>(await GET());

    expect(body.timeline).toEqual([
      { repo: "a/kit", openedAt: null, mergedAt: "2026-01-01T00:00:00Z" },
      {
        repo: "b/lib",
        openedAt: "2026-01-20T00:00:00Z",
        mergedAt: "2026-02-01T00:00:00Z",
      },
    ]);
  });

  it("leaves excluded repositories out even if search returns them", async () => {
    stubGitHub(
      [
        pr(1, "a/kit", "2026-01-01T00:00:00Z"),
        pr(2, "AshivLiving/React-ThreeSixty", "2026-02-01T00:00:00Z"),
      ],
      5
    );
    const body = await readJson<OpenSourceStats>(await GET());
    expect(body.mergedPrs).toBe(1);
    expect(body.repos).toEqual([{ repo: "a/kit", merged: 1 }]);
    expect(body.recent.map((p) => p.repo)).toEqual(["a/kit"]);
  });

  it("answers 502 when GitHub can't be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      })
    );

    const res = await GET();
    expect(res.status).toBe(502);
    await expect(readJson(res)).resolves.toEqual({
      error: "GitHub could not be reached",
    });
  });

  it("answers 502 when GitHub rate-limits the search", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("rate limited", { status: 403 }))
    );
    expect((await GET()).status).toBe(502);
  });
});
