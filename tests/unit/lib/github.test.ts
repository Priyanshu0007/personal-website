import { describe, it, expect, vi } from "vitest";
import {
  EXCLUDED_REPOS,
  GITHUB_REVALIDATE,
  githubLogin,
  isExcludedRepo,
  repoOf,
  searchIssues,
} from "@/lib/github";

const ok = (body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));

describe("githubLogin", () => {
  it.each([
    ["https://github.com/someone", "someone"],
    ["https://github.com/some-one/", "some-one"],
    ["  https://www.github.com/x  ", "x"],
  ])("reads the login from %s", (url, login) => {
    expect(githubLogin(url)).toBe(login);
  });

  it.each(["https://gitlab.com/someone", "https://github.com/a/b", ""])(
    "rejects %s",
    (url) => {
      expect(githubLogin(url)).toBeNull();
    }
  );
});

describe("repoOf", () => {
  it("turns an API repository URL into owner/name", () => {
    expect(repoOf("https://api.github.com/repos/acme/widgets")).toBe(
      "acme/widgets"
    );
  });
});

describe("searchIssues", () => {
  it("queries the configured API with the query encoded and a daily cache", async () => {
    const fetchMock = ok({ total_count: 0, items: [] });
    vi.stubGlobal("fetch", fetchMock);

    await searchIssues("author:x type:pr is:merged", 100);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit & { next?: { revalidate?: number } },
    ];
    expect(url).toBe(
      "http://github.test/search/issues?q=author%3Ax%20type%3Apr%20is%3Amerged&per_page=100"
    );
    expect(init.next?.revalidate).toBe(GITHUB_REVALIDATE);
    expect(init.headers).toMatchObject({
      Accept: "application/vnd.github+json",
    });
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("returns the parsed search", async () => {
    vi.stubGlobal(
      "fetch",
      ok({
        total_count: 1,
        items: [
          {
            title: "Fix",
            html_url: "https://github.com/a/b/pull/1",
            repository_url: "https://api.github.com/repos/a/b",
            closed_at: null,
            extra: "ignored",
          },
        ],
      })
    );
    await expect(searchIssues("q", 1)).resolves.toEqual({
      total_count: 1,
      items: [
        {
          title: "Fix",
          html_url: "https://github.com/a/b/pull/1",
          repository_url: "https://api.github.com/repos/a/b",
          closed_at: null,
        },
      ],
    });
  });

  it("throws when GitHub refuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("limit", { status: 403 }))
    );
    await expect(searchIssues("q", 1)).rejects.toThrow("403");
  });

  it("throws on an unexpected shape", async () => {
    vi.stubGlobal("fetch", ok({ items: "nope" }));
    await expect(searchIssues("q", 1)).rejects.toThrow();
  });

  it("sends the token when one is configured", async () => {
    vi.stubEnv("GITHUB_TOKEN", "ghp_test");
    vi.resetModules();
    const { searchIssues: search } = await import("@/lib/github");
    const fetchMock = ok({ total_count: 0, items: [] });
    vi.stubGlobal("fetch", fetchMock);

    await search("q", 1);

    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.headers).toMatchObject({ Authorization: "Bearer ghp_test" });
  });
});

describe("isExcludedRepo", () => {
  it("matches the exclude list case-insensitively", () => {
    expect(EXCLUDED_REPOS).toContain("ashivliving/react-threesixty");
    expect(EXCLUDED_REPOS).toContain("piyushgarg-dev/review-app");
    expect(isExcludedRepo("AshivLiving/React-ThreeSixty")).toBe(true);
    expect(isExcludedRepo("software-mansion/TypeGPU")).toBe(false);
  });
});
