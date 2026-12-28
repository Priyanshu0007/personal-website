/**
 * Unit tests for the metadata routes: robots.txt, sitemap.xml and the PWA
 * manifest. The data layer is mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import manifest from "@/app/manifest";
import personalJson from "@/data/personal.json";
import { buildBlog } from "@/tests/fixtures/blogs";

const dataMock = vi.hoisted(() => ({
  getProjectSlugs: vi.fn(async (): Promise<string[]> => []),
  getAllBlogs: vi.fn(async (): Promise<unknown[]> => []),
}));

vi.mock("@/lib/data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/data")>()),
  getProjectSlugs: dataMock.getProjectSlugs,
  getAllBlogs: dataMock.getAllBlogs,
}));
vi.mock("@/db", () => ({ db: {} }));

const SITE = personalJson.seo.siteUrl;

beforeEach(() => {
  dataMock.getProjectSlugs.mockResolvedValue([]);
  dataMock.getAllBlogs.mockResolvedValue([]);
});

describe("app/robots", () => {
  it("allows every crawler on every path", () => {
    expect(robots().rules).toEqual([{ userAgent: "*", allow: "/" }]);
  });

  it("points crawlers to the absolute sitemap URL", () => {
    expect(robots().sitemap).toBe(`${SITE}/sitemap.xml`);
  });
});

describe("app/sitemap", () => {
  it("lists every static page with absolute URLs", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).toEqual([
      SITE,
      `${SITE}/projects`,
      `${SITE}/blogs`,
      `${SITE}/uses`,
      `${SITE}/resume`,
      `${SITE}/rss.xml`,
      `${SITE}/projects/klame/privacy`,
    ]);
  });

  it("gives the home page the highest priority", async () => {
    const entries = await sitemap();
    const home = entries.find((e) => e.url === SITE);
    expect(home?.priority).toBe(1);
    for (const entry of entries) {
      expect(entry.priority).toBeGreaterThan(0);
      expect(entry.priority).toBeLessThanOrEqual(1);
    }
  });

  it("adds a monthly entry for every visible project", async () => {
    dataMock.getProjectSlugs.mockResolvedValue(["alpha", "beta"]);

    const entries = await sitemap();

    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          url: `${SITE}/projects/alpha`,
          changeFrequency: "monthly",
          priority: 0.8,
        }),
        expect.objectContaining({ url: `${SITE}/projects/beta` }),
      ])
    );
  });

  it("adds a blog entry whose lastModified is the publish date", async () => {
    dataMock.getAllBlogs.mockResolvedValue([
      buildBlog({ id: "my-post", date: "2025-04-01" }),
    ]);

    const entry = (await sitemap()).find(
      (e) => e.url === `${SITE}/blogs/my-post`
    );

    expect(entry).toMatchObject({ changeFrequency: "monthly", priority: 0.7 });
    expect(entry?.lastModified).toEqual(new Date("2025-04-01"));
  });

  it("falls back to 'now' when a blog has no date", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-02-02T00:00:00Z"));
    dataMock.getAllBlogs.mockResolvedValue([
      buildBlog({ id: "undated", date: "" }),
    ]);

    const entry = (await sitemap()).find((e) =>
      e.url.endsWith("/blogs/undated")
    );

    expect(entry?.lastModified).toEqual(new Date("2026-02-02T00:00:00Z"));
    vi.useRealTimers();
  });

  it("never lists the same URL twice", async () => {
    dataMock.getProjectSlugs.mockResolvedValue(["a", "b"]);
    dataMock.getAllBlogs.mockResolvedValue([
      buildBlog({ id: "x" }),
      buildBlog({ id: "y" }),
    ]);

    const urls = (await sitemap()).map((e) => e.url);

    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toHaveLength(7 + 2 + 2);
  });

  it("never lists the admin area", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.includes("/admin"))).toBe(false);
  });
});

describe("app/manifest", () => {
  it("describes an installable standalone PWA starting at /", () => {
    expect(manifest()).toMatchObject({
      start_url: "/",
      display: "standalone",
      short_name: "Priyanshu Gupta",
    });
  });

  it("uses the light background color for splash and theme", () => {
    const m = manifest();
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.theme_color).toBe(m.background_color);
  });

  it("ships a scalable SVG icon", () => {
    expect(manifest().icons).toEqual([
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ]);
  });
});
