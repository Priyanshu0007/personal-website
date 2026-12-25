/**
 * Per-page SEO metadata as rendered in the served HTML: titles, descriptions,
 * canonical URLs, Open Graph, Twitter cards and structured data.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import type { Page } from "@playwright/test";
import personal from "@/data/personal.json";

const SITE = personal.seo.siteUrl;
const meta = (page: Page, attr: "name" | "property", key: string) =>
  page.locator(`meta[${attr}="${key}"]`);

const PAGES = [
  { path: "/", title: personal.seo.title, canonical: SITE },
  {
    path: "/projects",
    title: "Projects | Priyanshu Gupta",
    canonical: `${SITE}/projects`,
  },
  {
    path: "/blogs",
    title: "Blogs | Priyanshu Gupta",
    canonical: `${SITE}/blogs`,
  },
  { path: "/uses", title: "Uses | Priyanshu Gupta", canonical: `${SITE}/uses` },
  {
    path: "/resume",
    title: "Resume | Priyanshu Gupta",
    canonical: `${SITE}/resume`,
  },
  {
    path: "/projects/orbit-analytics",
    title: "Orbit Analytics | Priyanshu Gupta",
    canonical: `${SITE}/projects/orbit-analytics`,
  },
];

for (const { path, title, canonical } of PAGES) {
  test(`${path} has a title, description, canonical URL and social tags`, async ({
    page,
  }) => {
    await page.goto(path);

    await expect(page).toHaveTitle(title);
    await expect(meta(page, "name", "description")).toHaveAttribute(
      "content",
      /.{20,}/
    );
    const href = await page
      .locator('link[rel="canonical"]')
      .getAttribute("href");
    expect(href?.replace(/\/$/, "")).toBe(canonical.replace(/\/$/, ""));

    await expect(meta(page, "property", "og:title")).toHaveAttribute(
      "content",
      /.+/
    );
    await expect(meta(page, "property", "og:description")).toHaveAttribute(
      "content",
      /.+/
    );
    await expect(meta(page, "name", "twitter:card")).toHaveAttribute(
      "content",
      "summary_large_image"
    );
  });
}

for (const path of [...PAGES.map((p) => p.path), "/blogs/rn-performance"]) {
  test(`${path} has a link preview image that exists`, async ({
    page,
    request,
  }) => {
    await page.goto(path);

    const image = await meta(page, "property", "og:image")
      .first()
      .getAttribute("content");
    await expect(meta(page, "name", "twitter:image").first()).toHaveAttribute(
      "content",
      image!
    );

    // Screenshots live on the CDN, which the suite doesn't call.
    if (image!.startsWith("https://cdn.jsdelivr.net/")) return;
    expect(image).toContain(`${SITE}/`);
    const res = await request.get(image!.slice(SITE.length));
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  });
}

test("the home page declares robots, theme colours, icons and the manifest", async ({
  page,
}) => {
  await page.goto("/");

  await expect(meta(page, "name", "robots")).toHaveAttribute(
    "content",
    /index/
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest"
  );
  await expect(page.locator('link[rel="icon"]').first()).toBeAttached();
  await expect(meta(page, "name", "twitter:creator")).toHaveAttribute(
    "content",
    personal.seo.twitterHandle
  );
  await expect(meta(page, "property", "og:url")).toHaveAttribute(
    "content",
    new RegExp(`^${SITE}`)
  );
});

test("the layout embeds Person and WebSite structured data", async ({
  page,
}) => {
  await page.goto("/");
  const data = (
    await page.locator('script[type="application/ld+json"]').allTextContents()
  ).map((t) => JSON.parse(t));

  const person = data.find((d) => d["@type"] === "Person");
  expect(person).toMatchObject({
    name: personal.name,
    url: expect.stringContaining(SITE),
  });
  expect(person.sameAs).toEqual(
    expect.arrayContaining([personal.socials.github])
  );

  const website = data.find((d) => d["@type"] === "WebSite");
  expect(website).toMatchObject({ url: expect.stringContaining(SITE) });
});

test("project pages share their first screenshot as og:image", async ({
  page,
}) => {
  await page.goto("/projects/orbit-analytics");
  // The page's explicit openGraph.images takes precedence over the
  // opengraph-image route.
  await expect(meta(page, "property", "og:image").first()).toHaveAttribute(
    "content",
    "https://cdn.jsdelivr.net/gh/e2e/assets/orbit-1.png"
  );
});

test("the generated project Open Graph image renders", async ({ request }) => {
  const res = await request.get("/projects/orbit-analytics/opengraph-image");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  expect((await res.body()).subarray(1, 4).toString()).toBe("PNG");
});

for (const path of [
  "/projects/orbit-analytics/opengraph-image",
  "/blogs/rn-performance/opengraph-image",
]) {
  test(`${path} comes from the cache, not drawn on request`, async ({
    request,
  }) => {
    const res = await request.get(path);
    // HIT, or STALE once an hour has passed. Without a prerendered copy
    // there is no such header.
    expect(res.headers()["x-nextjs-cache"]).toMatch(/^(HIT|STALE)$/);
  });
}

test("blog pages use article Open Graph metadata", async ({
  page,
  request,
}) => {
  await page.goto("/blogs/rn-performance");
  await expect(meta(page, "property", "og:type")).toHaveAttribute(
    "content",
    "article"
  );
  await expect(
    meta(page, "property", "article:published_time")
  ).toHaveAttribute("content", "2025-05-02");

  const res = await request.get("/blogs/rn-performance/opengraph-image");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
});
