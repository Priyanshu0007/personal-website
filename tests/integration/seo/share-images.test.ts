/**
 * Integration: the generated share images (`opengraph-image.tsx`) of
 * projects and blogs. Drawing one takes ~160ms, so every visible page's
 * image is drawn at build time and served from cache; without
 * `generateStaticParams` Next draws it again on every request (the page's own
 * `generateStaticParams` doesn't cover the image route).
 */
import { describe, it, expect, vi, beforeAll } from "vitest";
import * as projectImage from "@/app/projects/[slug]/opengraph-image";
import * as blogImage from "@/app/blogs/[slug]/opengraph-image";
import { revalidate as projectPageRevalidate } from "@/app/projects/[slug]/page";
import { revalidate as blogPageRevalidate } from "@/app/blogs/[slug]/page";
import { getTestDb, seedBlogs, seedProjects } from "@/tests/helpers/test-db";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

beforeAll(async () => {
  const testDb = await getTestDb();
  await testDb.reset();
  await seedProjects(testDb.db, [
    buildProject({ slug: "first" }),
    buildProject({ slug: "second" }),
    buildProject({ slug: "draft", hide: true }),
  ]);
  await seedBlogs(testDb.db, [
    buildBlog({ id: "published" }),
    buildBlog({ id: "unpublished", hide: true }),
  ]);
});

describe("generated share images", () => {
  it("draws one ahead of time for every visible project", async () => {
    const params = await projectImage.generateStaticParams();
    expect(params.map((p) => p.slug).sort()).toEqual(["first", "second"]);
  });

  it("draws one ahead of time for every visible blog", async () => {
    await expect(blogImage.generateStaticParams()).resolves.toEqual([
      { slug: "published" },
    ]);
  });

  it("refreshes them as often as the pages they belong to", () => {
    expect(projectImage.revalidate).toBe(projectPageRevalidate);
    expect(blogImage.revalidate).toBe(blogPageRevalidate);
  });
});
