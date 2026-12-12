/**
 * /blogs and /blogs/[slug].
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import { hiddenBlog, visibleBlogs } from "@/tests/e2e/support/seed";
import { formatDate } from "@/utils/formatters";

const blogCard = (
  page: import("@playwright/test").Page,
  blog: (typeof visibleBlogs)[number]
) =>
  page.getByRole("link", {
    name: `Read article: ${blog.title} on ${blog.platform}`,
  });

test.describe("/blogs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/blogs");
  });

  test("lists every visible article", async ({ page }) => {
    await expect(page).toHaveTitle(/^Blogs \|/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "My Blogs"
    );
    await expect(
      page.getByRole("link", { name: /^Read article:/ })
    ).toHaveCount(visibleBlogs.length);

    for (const blog of visibleBlogs) {
      const card = blogCard(page, blog);
      await expect(card).toBeVisible();
      await expect(card).toContainText(blog.platform);
      await expect(card).toContainText(formatDate(blog.date));
    }
  });

  test("never lists a hidden article", async ({ page }) => {
    await expect(page.getByText(hiddenBlog.title)).toHaveCount(0);
  });

  test("article cards link out to the original post in a new tab", async ({
    page,
    context,
    network,
  }) => {
    const blog = visibleBlogs[0]!;
    const card = blogCard(page, blog);
    await expect(card).toHaveAttribute("href", blog.url);
    await expect(card).toHaveAttribute("target", "_blank");

    // The click opens a new tab that requests the post; the network fixture
    // blocks the external site, so check the request instead of the page.
    const popupPromise = context.waitForEvent("page");
    await card.click();
    const popup = await popupPromise;
    await expect.poll(() => network).toContain(blog.url);
    await expect(page).toHaveURL(/\/blogs$/);
    await popup.close();
  });
});

test.describe("/blogs/[slug]", () => {
  const blog = visibleBlogs[1]!;

  test("shows the article summary and a link to the full post", async ({
    page,
  }) => {
    await page.goto(`/blogs/${blog.id}`);

    await expect(page).toHaveTitle(`${blog.title} | Priyanshu Gupta`);
    await expect(
      page.getByRole("heading", { level: 1, name: blog.title })
    ).toBeVisible();
    const header = page.locator("#blog-detail header");
    await expect(header).toContainText(blog.platform);
    await expect(header).toContainText(
      formatDate(blog.date, { month: "long", day: "numeric", year: "numeric" })
    );
    await expect(
      page.getByText(`Read Full Article on ${blog.platform}`)
    ).toBeVisible();

    const read = page.locator("#read-external-blog-btn");
    await expect(read).toHaveAttribute("href", blog.url);
    await expect(read).toHaveText(`Read on ${blog.platform}`);
  });

  test("suggests up to three other articles", async ({ page }) => {
    await page.goto(`/blogs/${blog.id}`);
    const more = page
      .locator("section, div")
      .filter({
        has: page.getByRole("heading", { name: "More Articles" }),
      })
      .last();

    const related = visibleBlogs.filter((b) => b.id !== blog.id).slice(0, 3);
    for (const other of related) {
      await expect(more.getByText(other.title)).toBeVisible();
    }
    await expect(more.getByText(blog.title, { exact: true })).toHaveCount(0);
  });

  test("embeds Article structured data", async ({ page }) => {
    await page.goto(`/blogs/${blog.id}`);
    const data = (
      await page.locator('script[type="application/ld+json"]').allTextContents()
    ).map((t) => JSON.parse(t));
    const article = data.find((d) => d.headline === blog.title);
    expect(article).toMatchObject({ datePublished: blog.date });
  });

  for (const [label, slug] of [
    ["a hidden article", hiddenBlog.id],
    ["an unknown article", "nope-not-here"],
  ] as const) {
    test(`${label} shows the 404 page and is not indexed`, async ({ page }) => {
      await page.goto(`/blogs/${slug}`);

      // Streaming has started (HTTP 200) when notFound() runs; see the
      // matching project test. The page is marked noindex instead.
      await expect(
        page.locator('meta[name="robots"][content="noindex"]').first()
      ).toBeAttached();
      await expect(page.getByRole("heading", { level: 1 })).toContainText(
        "This page fell off the line"
      );
      await expect(page.getByText(hiddenBlog.title)).toHaveCount(0);
    });
  }
});
