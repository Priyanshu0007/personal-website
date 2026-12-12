/**
 * Integration: sitemap.xml and rss.xml built from real database content.
 * Hidden content must never leak into public feeds.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import sitemap from "@/app/sitemap";
import { GET as rss } from "@/app/rss.xml/route";
import {
  getTestDb,
  seedBlogs,
  seedProjects,
  type TestDb,
} from "@/tests/helpers/test-db";
import { projectCatalog } from "@/tests/fixtures/projects";
import { blogCatalog } from "@/tests/fixtures/blogs";
import personal from "@/data/personal.json";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);

const SITE = personal.seo.siteUrl;
let testDb: TestDb;

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
  await seedProjects(testDb.db, projectCatalog);
  await seedBlogs(testDb.db, blogCatalog);
});

describe("sitemap.xml", () => {
  it("lists every visible project and blog", async () => {
    const urls = (await sitemap()).map((e) => e.url);

    for (const project of projectCatalog.filter((p) => !p.hide)) {
      expect(urls).toContain(`${SITE}/projects/${project.slug}`);
    }
    for (const blog of blogCatalog.filter((b) => !b.hide)) {
      expect(urls).toContain(`${SITE}/blogs/${blog.id}`);
    }
  });

  it("never lists hidden projects or blogs", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).not.toContain(`${SITE}/projects/secret-prototype`);
    expect(urls).not.toContain(`${SITE}/blogs/draft-post`);
  });
});

describe("rss.xml", () => {
  it("contains one item per visible blog and no drafts", async () => {
    const xml = await (await rss()).text();

    expect(xml.match(/<item>/g)).toHaveLength(
      blogCatalog.filter((b) => !b.hide).length
    );
    expect(xml).toContain("A Guide to Server Actions");
    expect(xml).not.toContain("Unpublished Draft");
  });

  it("links each item to the original article", async () => {
    const xml = await (await rss()).text();
    expect(xml).toContain("<link>https://dev.to/test/react-native-perf</link>");
  });
});
