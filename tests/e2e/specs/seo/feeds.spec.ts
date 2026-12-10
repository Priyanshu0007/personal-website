/**
 * Machine-readable routes: robots.txt, sitemap.xml, rss.xml, the web app
 * manifest and the icons.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import personal from "@/data/personal.json";
import {
  hiddenBlog,
  hiddenProject,
  visibleBlogs,
  visibleProjects,
} from "@/tests/e2e/support/seed";

const SITE = personal.seo.siteUrl;

test("robots.txt allows crawling and points to the sitemap", async ({
  request,
}) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/plain");
  const body = await res.text();
  expect(body).toMatch(/User-Agent: \*/i);
  expect(body).toMatch(/Allow: \//);
  expect(body).toContain(`Sitemap: ${SITE}/sitemap.xml`);
});

test.describe("sitemap.xml", () => {
  let locs: string[] = [];

  test.beforeEach(async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("xml");
    const xml = await res.text();
    expect(xml).toContain(
      'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
    );
    locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  });

  test("lists every static route", async () => {
    for (const path of ["", "/projects", "/blogs", "/uses", "/resume"]) {
      expect(locs).toContain(`${SITE}${path}`);
    }
  });

  test("lists every visible project and blog, and no hidden ones", async () => {
    for (const p of visibleProjects)
      expect(locs).toContain(`${SITE}/projects/${p.slug}`);
    for (const b of visibleBlogs)
      expect(locs).toContain(`${SITE}/blogs/${b.id}`);
    expect(locs).not.toContain(`${SITE}/projects/${hiddenProject.slug}`);
    expect(locs).not.toContain(`${SITE}/blogs/${hiddenBlog.id}`);
  });

  test("every listed page on this site actually loads", async ({ request }) => {
    for (const loc of locs) {
      const path = loc.replace(SITE, "") || "/";
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
    }
  });
});

test("rss.xml is a valid feed of the visible blogs", async ({ request }) => {
  const res = await request.get("/rss.xml");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/xml; charset=utf-8");
  const xml = await res.text();

  expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  expect(xml).toContain('<rss version="2.0"');
  expect(xml).toContain(`<link>${SITE}/blogs</link>`);
  const items = [...xml.matchAll(/<item>[\s\S]*?<\/item>/g)].map((m) => m[0]);
  expect(items).toHaveLength(visibleBlogs.length);
  for (const blog of visibleBlogs)
    expect(xml).toContain(`<![CDATA[${blog.title}]]>`);
  expect(xml).not.toContain(hiddenBlog.title);
});

test("the web app manifest describes an installable app", async ({
  request,
}) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest).toMatchObject({
    short_name: "Priyanshu Gupta",
    start_url: "/",
    display: "standalone",
    background_color: expect.stringMatching(/^#/),
    theme_color: expect.stringMatching(/^#/),
  });
  expect(manifest.name).toEqual(expect.any(String));
  expect(Array.isArray(manifest.icons)).toBe(true);
});

test("the favicon is served", async ({ request }) => {
  const res = await request.get("/icon.svg");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/svg+xml");
});

test("the linked Apple touch icon is served", async ({ page, request }) => {
  // KNOWN BUG: the page links /apple-icon.svg but that URL returns 404.
  // Next.js only serves the apple-icon file convention as .png/.jpg/.jpeg.
  test.fail();
  test.info().annotations.push({
    type: "known-bug",
    description:
      "<link rel=apple-touch-icon href=/apple-icon.svg> points to a 404",
  });
  await page.goto("/");
  const href = await page
    .locator('link[rel="apple-touch-icon"]')
    .getAttribute("href");
  expect(href).toBeTruthy();
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
});
