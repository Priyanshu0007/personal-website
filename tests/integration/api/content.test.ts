/**
 * Integration: /api/blogs and /api/home route handlers against a real
 * in-memory Postgres.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { GET as getBlogs } from "@/app/api/blogs/route";
import { GET as getHome } from "@/app/api/home/route";
import {
  getTestDb,
  seedBlogs,
  seedProjects,
  type TestDb,
} from "@/tests/helpers/test-db";
import { readJson } from "@/tests/helpers/http";
import { buildBlog, blogCatalog } from "@/tests/fixtures/blogs";
import { buildProject } from "@/tests/fixtures/projects";
import type { Blog, Project } from "@/types";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);

let testDb: TestDb;

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
});

describe("GET /api/blogs", () => {
  it("returns every visible blog with cleaned URLs", async () => {
    await seedBlogs(testDb.db, [
      ...blogCatalog,
      buildBlog({ id: "quoted", url: '  "https://medium.com/@me/quoted"  ' }),
    ]);

    const res = await getBlogs();
    const body = await readJson<Blog[]>(res);

    expect(res.status).toBe(200);
    expect(body.map((b) => b.id).sort()).toEqual(
      [...blogCatalog.filter((b) => !b.hide).map((b) => b.id), "quoted"].sort()
    );
    expect(body.find((b) => b.id === "quoted")?.url).toBe(
      "https://medium.com/@me/quoted"
    );
  });

  it("leaves hidden blogs out", async () => {
    await seedBlogs(testDb.db, blogCatalog);
    const body = await readJson<Blog[]>(await getBlogs());
    expect(body.map((b) => b.id)).not.toContain("draft-post");
  });

  it("returns [] for an empty table", async () => {
    expect(await readJson(await getBlogs())).toEqual([]);
  });
});

describe("GET /api/home", () => {
  it("returns only featured projects, capped at 6", async () => {
    await seedProjects(testDb.db, [
      ...Array.from({ length: 8 }, (_, i) =>
        buildProject({ slug: `featured-${i}`, featured: true })
      ),
      buildProject({ slug: "not-featured", featured: false }),
    ]);

    const body = await readJson<{ projects: Project[] }>(await getHome());

    expect(body.projects).toHaveLength(6);
    expect(body.projects.every((p) => p.featured)).toBe(true);
    expect(body.projects.map((p) => p.slug)).not.toContain("not-featured");
  });

  it("returns at most 3 blogs", async () => {
    await seedBlogs(
      testDb.db,
      Array.from({ length: 5 }, () => buildBlog())
    );
    const body = await readJson<{ blogs: Blog[] }>(await getHome());
    expect(body.blogs).toHaveLength(3);
  });

  it("leaves hidden items out, and they don't use up a slot", async () => {
    await seedProjects(testDb.db, [
      ...Array.from({ length: 6 }, (_, i) =>
        buildProject({ slug: `hidden-${i}`, featured: true, hide: true })
      ),
      buildProject({ slug: "visible", featured: true }),
    ]);
    await seedBlogs(testDb.db, [
      ...Array.from({ length: 3 }, (_, i) =>
        buildBlog({ id: `hidden-${i}`, hide: true })
      ),
      buildBlog({ id: "visible" }),
    ]);

    const body = await readJson<{ projects: Project[]; blogs: Blog[] }>(
      await getHome()
    );

    expect(body.projects.map((p) => p.slug)).toEqual(["visible"]);
    expect(body.blogs.map((b) => b.id)).toEqual(["visible"]);
  });

  it("cleans project and blog URLs", async () => {
    await seedProjects(testDb.db, [
      buildProject({
        featured: true,
        thumbnail: "'https://cdn.jsdelivr.net/t.png'",
        images: ['"https://cdn.jsdelivr.net/1.png"'],
      }),
    ]);
    await seedBlogs(testDb.db, [buildBlog({ url: ' "https://dev.to/me/x" ' })]);

    const body = await readJson<{ projects: Project[]; blogs: Blog[] }>(
      await getHome()
    );

    expect(body.projects[0]?.thumbnail).toBe("https://cdn.jsdelivr.net/t.png");
    expect(body.projects[0]?.images).toEqual([
      "https://cdn.jsdelivr.net/1.png",
    ]);
    expect(body.blogs[0]?.url).toBe("https://dev.to/me/x");
  });

  it("returns empty lists for an empty database", async () => {
    expect(await readJson(await getHome())).toEqual({
      projects: [],
      blogs: [],
    });
  });
});
