/**
 * Integration: lib/data query functions against a real in-memory Postgres.
 * Checks that the real SQL filters hidden content and orders results as
 * the pages expect.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import {
  getAllProjects,
  getFeaturedProjects,
  getProjectBySlug,
  getProjectSlugs,
  getAdjacentProjects,
  getAllBlogs,
  getBlogById,
} from "@/lib/data";
import {
  getTestDb,
  seedBlogs,
  seedProjects,
  type TestDb,
} from "@/tests/helpers/test-db";
import { buildProject, projectCatalog } from "@/tests/fixtures/projects";
import { buildBlog, blogCatalog } from "@/tests/fixtures/blogs";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);

let testDb: TestDb;

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
  await seedProjects(testDb.db, projectCatalog);
  await seedBlogs(testDb.db, blogCatalog);
});

describe("lib/data (real database)", () => {
  describe("projects", () => {
    it("getAllProjects returns only visible projects", async () => {
      const slugs = (await getAllProjects()).map((p) => p.slug);
      expect(slugs).toHaveLength(projectCatalog.length - 1);
      expect(slugs).not.toContain("secret-prototype");
    });

    it("getFeaturedProjects returns featured AND visible projects", async () => {
      const slugs = (await getFeaturedProjects()).map((p) => p.slug).sort();
      expect(slugs).toEqual(["fitness-tracker", "portfolio-site"]);
    });

    it("getProjectBySlug finds visible projects and hides drafts", async () => {
      await expect(getProjectBySlug("kanban-board")).resolves.toMatchObject({
        title: "Kanban Board",
        techStack: expect.any(Array),
      });
      await expect(
        getProjectBySlug("secret-prototype")
      ).resolves.toBeUndefined();
      await expect(getProjectBySlug("does-not-exist")).resolves.toBeUndefined();
    });

    it("getProjectSlugs lists visible slugs for static generation", async () => {
      const slugs = await getProjectSlugs();
      expect(slugs.sort()).toEqual(
        projectCatalog
          .filter((p) => !p.hide)
          .map((p) => p.slug)
          .sort()
      );
    });

    it("getAdjacentProjects walks the visible list in stored order", async () => {
      const ordered = (await getAllProjects()).map((p) => p.slug);
      const middle = ordered[1];
      if (!middle) throw new Error("need at least 2 projects");

      const { prev, next } = await getAdjacentProjects(middle);

      expect(prev?.slug).toBe(ordered[0]);
      expect(next?.slug).toBe(ordered[2]);
    });

    it("cleans URLs that were stored dirty", async () => {
      await seedProjects(testDb.db, [
        buildProject({
          slug: "dirty",
          thumbnail: ' "https://cdn.jsdelivr.net/t.png" ',
        }),
      ]);
      const project = await getProjectBySlug("dirty");
      expect(project?.thumbnail).toBe("https://cdn.jsdelivr.net/t.png");
    });
  });

  describe("blogs", () => {
    it("getAllBlogs returns only visible blogs", async () => {
      const ids = (await getAllBlogs()).map((b) => b.id);
      expect(ids).toHaveLength(blogCatalog.length - 1);
      expect(ids).not.toContain("draft-post");
    });

    it("getBlogById finds visible blogs and hides drafts", async () => {
      await expect(getBlogById("tailwind-v4")).resolves.toMatchObject({
        platform: "Hashnode",
      });
      await expect(getBlogById("draft-post")).resolves.toBeUndefined();
      await expect(getBlogById("missing")).resolves.toBeUndefined();
    });

    it("cleans stored blog URLs", async () => {
      await seedBlogs(testDb.db, [
        buildBlog({ id: "dirty", url: "'https://dev.to/me/dirty'" }),
      ]);
      await expect(getBlogById("dirty")).resolves.toMatchObject({
        url: "https://dev.to/me/dirty",
      });
    });
  });
});
