/**
 * Integration: /blogs and /blogs/[slug] rendered from a real in-memory
 * Postgres, including their metadata and static params.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import BlogsPage, { metadata as blogsMetadata } from "@/app/blogs/page";
import BlogDetailPage, {
  generateMetadata,
  generateStaticParams,
} from "@/app/blogs/[slug]/page";
import { getTestDb, seedBlogs, type TestDb } from "@/tests/helpers/test-db";
import { renderServerComponent } from "@/tests/helpers/render";
import { isNotFoundError } from "@/tests/helpers/next-errors";
import { blogCatalog, buildBlog } from "@/tests/fixtures/blogs";
import personal from "@/data/personal.json";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const visibleBlogs = blogCatalog.filter((b) => !b.hide);

let testDb: TestDb;

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
  await seedBlogs(testDb.db, blogCatalog);
});

describe("/blogs", () => {
  it("lists every visible article as an h2 card", async () => {
    await renderServerComponent(BlogsPage());

    const titles = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(titles.sort()).toEqual(visibleBlogs.map((b) => b.title).sort());
    expect(screen.queryByText("Unpublished Draft")).not.toBeInTheDocument();
  });

  it("links each card to the external article", async () => {
    await renderServerComponent(BlogsPage());
    expect(
      screen.getByRole("link", {
        name: "Read article: React Native Performance Tips on Dev.to",
      })
    ).toHaveAttribute("href", "https://dev.to/test/react-native-perf");
  });

  it("shows an empty state when there are no articles", async () => {
    await testDb.reset();
    await renderServerComponent(BlogsPage());
    expect(
      screen.getByRole("heading", { name: "No Articles Yet" })
    ).toBeInTheDocument();
  });
});

describe("/blogs metadata", () => {
  it("shares this site's own URL and preview image", () => {
    expect(blogsMetadata.openGraph).toMatchObject({
      url: "/blogs",
      images: [personal.seo.ogImage],
    });
    // Next copies the Open Graph image to the Twitter card when it has none.
    expect(blogsMetadata.twitter).not.toHaveProperty("images");
  });
});

describe("/blogs/[slug]", () => {
  describe("generateStaticParams", () => {
    it("pre-renders every visible blog only", async () => {
      const slugs = (await generateStaticParams()).map((p) => p.slug).sort();
      expect(slugs).toEqual(visibleBlogs.map((b) => b.id).sort());
    });
  });

  describe("generateMetadata", () => {
    it("builds article metadata with an absolute canonical URL", async () => {
      const meta = await generateMetadata(params("tailwind-v4"));
      const canonical = `${personal.seo.siteUrl}/blogs/tailwind-v4`;

      expect(meta.title).toBe("What's New in Tailwind v4");
      expect(meta.alternates?.canonical).toBe(canonical);
      expect(meta.openGraph).toMatchObject({
        type: "article",
        url: canonical,
        publishedTime: "2025-01-20",
      });
      expect(meta.keywords).toEqual(
        expect.arrayContaining(["What's New in Tailwind v4", "Hashnode"])
      );
    });

    it("shares the cover, or leaves the image to the generated card", async () => {
      await seedBlogs(testDb.db, [
        buildBlog({
          id: "covered",
          thumbnail: "https://cdn.jsdelivr.net/c.png",
        }),
      ]);
      const covered = await generateMetadata(params("covered"));
      expect(covered.openGraph?.images).toEqual([
        { url: "https://cdn.jsdelivr.net/c.png" },
      ]);

      // Even an empty `images` stops Next from using opengraph-image.tsx.
      const plain = await generateMetadata(params("tailwind-v4"));
      expect(plain.openGraph).not.toHaveProperty("images");
      expect(plain.twitter).not.toHaveProperty("images");
    });

    it("falls back to 'Blog Not Found' for unknown or hidden posts", async () => {
      await expect(generateMetadata(params("nope"))).resolves.toEqual({
        title: "Blog Not Found",
      });
      await expect(generateMetadata(params("draft-post"))).resolves.toEqual({
        title: "Blog Not Found",
      });
    });
  });

  describe("page", () => {
    it("renders the article summary with a link to the original", async () => {
      await renderServerComponent(
        BlogDetailPage(params("server-actions-guide"))
      );

      expect(
        screen.getByRole("heading", {
          level: 1,
          name: "A Guide to Server Actions",
        })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Read Full Article on Medium" })
      ).toBeInTheDocument();
      const cta = screen.getByRole("link", { name: /Read on Medium/ });
      expect(cta).toHaveAttribute("href", blogCatalog[0]?.url);
      expect(
        screen.getByRole("button", { name: "Go back" })
      ).toBeInTheDocument();
    });

    it("shows up to 3 related articles, excluding the current one and drafts", async () => {
      await seedBlogs(testDb.db, [
        buildBlog({ title: "Extra One" }),
        buildBlog({ title: "Extra Two" }),
      ]);
      await renderServerComponent(
        BlogDetailPage(params("server-actions-guide"))
      );

      const related = screen
        .getAllByRole("link", { name: /^Read article:/ })
        .map((l) => l.getAttribute("aria-label"));
      expect(related).toHaveLength(3);
      expect(related.join()).not.toContain("A Guide to Server Actions");
      expect(related.join()).not.toContain("Unpublished Draft");
    });

    it("embeds Article structured data", async () => {
      await renderServerComponent(BlogDetailPage(params("tailwind-v4")));
      const blocks = Array.from(
        document.querySelectorAll('script[type="application/ld+json"]')
      ).map((s) => JSON.parse(s.textContent ?? "{}"));

      const article = blocks.find((b) => b["@type"] !== "BreadcrumbList");
      expect(article).toMatchObject({
        headline: "What's New in Tailwind v4",
        datePublished: "2025-01-20",
      });
      const breadcrumb = blocks.find((b) => b["@type"] === "BreadcrumbList");
      expect(breadcrumb?.itemListElement).toHaveLength(3);
    });

    it.each(["does-not-exist", "draft-post"])("404s for %s", async (slug) => {
      await expect(BlogDetailPage(params(slug))).rejects.toSatisfy(
        isNotFoundError
      );
    });

    it("shows the hero image only when the post has a thumbnail", async () => {
      await renderServerComponent(BlogDetailPage(params("tailwind-v4")));
      expect(
        within(document.body).queryByRole("img", { name: /Hero image/ })
      ).toBeNull();
    });
  });
});
