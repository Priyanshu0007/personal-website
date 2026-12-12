/**
 * Integration: admin Server Actions + Zod validation + Drizzle against a
 * real in-memory Postgres. Checks what is actually stored, not which calls
 * were made.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { projects, blogs } from "@/db/schema";
import {
  createProject,
  updateProject,
  deleteProject,
  toggleProjectVisibility,
  createBlog,
  updateBlog,
  deleteBlog,
  toggleBlogVisibility,
} from "@/actions/admin";
import {
  getTestDb,
  seedBlogs,
  seedProjects,
  type TestDb,
} from "@/tests/helpers/test-db";
import { buildProject, buildProjectInput } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);

let testDb: TestDb;

const allProjects = () =>
  testDb.db.select().from(projects).orderBy(projects.id);
const allBlogs = () => testDb.db.select().from(blogs);

function blogInput(overrides: Record<string, unknown> = {}) {
  const { thumbnail: _thumbnail, ...blog } = buildBlog();
  return { ...blog, ...overrides };
}

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
});

describe("project actions", () => {
  describe("createProject", () => {
    it("persists a new project with every field", async () => {
      const input = buildProjectInput({
        slug: "weather-app",
        title: "Weather App",
        category: "next-js",
        techStack: ["Next.js", "SWR"],
        highlights: ["Offline first"],
        isFavorite: true,
        featured: true,
      });

      await expect(createProject(input)).resolves.toEqual({ success: true });

      const [stored] = await allProjects();
      expect(stored).toMatchObject({
        id: 1,
        slug: "weather-app",
        title: "Weather App",
        category: "next-js",
        techStack: ["Next.js", "SWR"],
        highlights: ["Offline first"],
        isFavorite: true,
        featured: true,
        hide: false,
      });
    });

    it("stores empty optional URLs as NULL", async () => {
      await createProject(buildProjectInput({ liveUrl: "", githubUrl: null }));
      const [stored] = await allProjects();
      expect(stored?.liveUrl).toBeNull();
      expect(stored?.githubUrl).toBeNull();
    });

    it("stores nothing when validation fails", async () => {
      const result = await createProject(
        buildProjectInput({ slug: "NOT VALID" })
      );
      expect(result).toHaveProperty("error.slug");
      await expect(allProjects()).resolves.toHaveLength(0);
    });

    it("rejects a duplicate slug via the unique constraint", async () => {
      await createProject(buildProjectInput({ slug: "taken" }));
      await expect(
        createProject(buildProjectInput({ slug: "taken" }))
      ).rejects.toThrow();
      await expect(allProjects()).resolves.toHaveLength(1);
    });

    it("revalidates the cache once the row is stored", async () => {
      await createProject(buildProjectInput());
      expect(revalidateTag).toHaveBeenCalledWith("projects", "default");
      expect(revalidatePath).toHaveBeenCalledWith("/projects");
    });
  });

  describe("updateProject", () => {
    it("updates only the targeted row", async () => {
      const [a, b] = await seedProjects(testDb.db, [
        buildProject({ slug: "a", title: "A" }),
        buildProject({ slug: "b", title: "B" }),
      ]);
      if (!a || !b) throw new Error("seed failed");

      await updateProject(
        a.id,
        buildProjectInput({ slug: "a-renamed", title: "A2", githubUrl: "" })
      );

      const rows = await allProjects();
      expect(rows.find((r) => r.id === a.id)).toMatchObject({
        slug: "a-renamed",
        title: "A2",
        githubUrl: null,
      });
      expect(rows.find((r) => r.id === b.id)).toMatchObject({
        slug: "b",
        title: "B",
      });
    });

    it("leaves the row untouched when validation fails", async () => {
      const [row] = await seedProjects(testDb.db, [
        buildProject({ title: "Original" }),
      ]);
      if (!row) throw new Error("seed failed");

      const result = await updateProject(
        row.id,
        buildProjectInput({ title: "" })
      );

      expect(result).toHaveProperty("error.title");
      const [stored] = await allProjects();
      expect(stored?.title).toBe("Original");
    });

    it("is a no-op for an id that does not exist", async () => {
      await seedProjects(testDb.db, [buildProject({ slug: "only" })]);
      await expect(updateProject(999, buildProjectInput())).resolves.toEqual({
        success: true,
      });
      const rows = await allProjects();
      expect(rows.map((r) => r.slug)).toEqual(["only"]);
    });
  });

  describe("deleteProject", () => {
    it("removes exactly the targeted project", async () => {
      const [a] = await seedProjects(testDb.db, [
        buildProject({ slug: "a" }),
        buildProject({ slug: "b" }),
      ]);
      if (!a) throw new Error("seed failed");

      await deleteProject(a.id);

      expect((await allProjects()).map((r) => r.slug)).toEqual(["b"]);
    });
  });

  describe("toggleProjectVisibility", () => {
    it("hides a visible project and shows it again", async () => {
      const [row] = await seedProjects(testDb.db, [
        buildProject({ hide: false }),
      ]);
      if (!row) throw new Error("seed failed");

      await toggleProjectVisibility(row.id, false);
      expect((await allProjects())[0]?.hide).toBe(true);

      await toggleProjectVisibility(row.id, true);
      expect((await allProjects())[0]?.hide).toBe(false);
    });
  });
});

describe("blog actions", () => {
  it("createBlog persists a blog and rejects duplicate ids", async () => {
    await createBlog(
      blogInput({ id: "hello-world", url: "https://medium.com/@me/hello" })
    );
    const [stored] = await allBlogs();
    expect(stored).toMatchObject({
      id: "hello-world",
      url: "https://medium.com/@me/hello",
      hide: false,
    });

    await expect(
      createBlog(blogInput({ id: "hello-world" }))
    ).rejects.toThrow();
    await expect(allBlogs()).resolves.toHaveLength(1);
  });

  it("stores a cover image, and clears it when emptied", async () => {
    await createBlog(
      blogInput({ id: "covered", thumbnail: "https://miro.medium.com/c.png" })
    );
    expect((await allBlogs())[0]).toMatchObject({
      thumbnail: "https://miro.medium.com/c.png",
    });

    await updateBlog("covered", blogInput({ id: "covered", thumbnail: "" }));
    expect((await allBlogs())[0]).toMatchObject({ thumbnail: null });
  });

  it("createBlog stores nothing for invalid input", async () => {
    const result = await createBlog(blogInput({ url: "nope" }));
    expect(result).toHaveProperty("error.url");
    await expect(allBlogs()).resolves.toHaveLength(0);
  });

  it("updateBlog edits fields but never the primary key", async () => {
    await seedBlogs(testDb.db, [buildBlog({ id: "keep-me", title: "Old" })]);

    await updateBlog(
      "keep-me",
      blogInput({ id: "attempted-rename", title: "New" })
    );

    const rows = await allBlogs();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "keep-me", title: "New" });
  });

  it("deleteBlog removes the blog", async () => {
    await seedBlogs(testDb.db, [
      buildBlog({ id: "x" }),
      buildBlog({ id: "y" }),
    ]);
    await deleteBlog("x");
    expect((await allBlogs()).map((b) => b.id)).toEqual(["y"]);
  });

  it("toggleBlogVisibility flips the stored hide flag", async () => {
    await seedBlogs(testDb.db, [buildBlog({ id: "t", hide: true })]);
    await toggleBlogVisibility("t", true);
    const [row] = await testDb.db.select().from(blogs).where(eq(blogs.id, "t"));
    expect(row?.hide).toBe(false);
  });
});
