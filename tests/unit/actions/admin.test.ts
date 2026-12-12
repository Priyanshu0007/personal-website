/**
 * Unit tests for the admin Server Actions. The database is a scripted mock
 * and `next/cache` is a spy (tests/mocks/next-cache.ts). The real
 * persistence behaviour is covered in tests/integration/actions/admin.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { revalidatePath, revalidateTag } from "next/cache";
import { dbMock } from "@/tests/mocks/db";
import { projects, blogs } from "@/db/schema";
import { buildProjectInput } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";
import {
  toggleProjectVisibility,
  toggleBlogVisibility,
  createProject,
  updateProject,
  deleteProject,
  createBlog,
  updateBlog,
  deleteBlog,
} from "@/actions/admin";

vi.mock("@/db", () =>
  import("@/tests/mocks/db").then((m) => ({ db: m.dbMock.db }))
);
vi.mock("drizzle-orm", async (importOriginal) =>
  (await import("@/tests/mocks/db")).withInspectableOperators(
    await importOriginal()
  )
);

const revalidatedPaths = () =>
  vi.mocked(revalidatePath).mock.calls.map((c) => c[0]);

function blogInput(overrides: Record<string, unknown> = {}) {
  const { thumbnail: _thumbnail, ...blog } = buildBlog({ id: "my-post" });
  return { ...blog, ...overrides };
}

beforeEach(() => {
  dbMock.reset();
});

describe("actions/admin", () => {
  // ── Visibility toggles ─────────────────────────────────────────
  describe("toggleProjectVisibility", () => {
    it.each([
      [false, true],
      [true, false],
    ])(
      "flips hide=%s to hide=%s for the given project",
      async (current, next) => {
        await toggleProjectVisibility(7, current);

        expect(dbMock.db.update).toHaveBeenCalledWith(projects);
        const chain = dbMock.lastChain("update");
        expect(chain.set).toHaveBeenCalledWith({ hide: next });
        expect(chain.where).toHaveBeenCalledWith({
          op: "eq",
          column: projects.id,
          value: 7,
        });
      }
    );

    it("invalidates the projects cache tag and affected routes", async () => {
      await toggleProjectVisibility(1, false);

      expect(revalidateTag).toHaveBeenCalledWith("projects", "default");
      expect(revalidatedPaths()).toEqual(["/admin", "/projects", "/"]);
    });
  });

  describe("toggleBlogVisibility", () => {
    it("flips the blog's hide flag", async () => {
      await toggleBlogVisibility("my-post", true);

      expect(dbMock.db.update).toHaveBeenCalledWith(blogs);
      const chain = dbMock.lastChain("update");
      expect(chain.set).toHaveBeenCalledWith({ hide: false });
      expect(chain.where).toHaveBeenCalledWith({
        op: "eq",
        column: blogs.id,
        value: "my-post",
      });
    });

    it("invalidates the blogs cache tag and affected routes", async () => {
      await toggleBlogVisibility("x", false);

      expect(revalidateTag).toHaveBeenCalledWith("blogs", "default");
      expect(revalidatedPaths()).toEqual(["/admin", "/blogs", "/"]);
    });
  });

  // ── Projects ───────────────────────────────────────────────────
  describe("createProject", () => {
    it("inserts a validated project and reports success", async () => {
      const input = buildProjectInput({
        slug: "new-thing",
        title: "New Thing",
      });

      await expect(createProject(input)).resolves.toEqual({ success: true });

      expect(dbMock.db.insert).toHaveBeenCalledWith(projects);
      expect(dbMock.lastChain("insert").values).toHaveBeenCalledWith(
        expect.objectContaining({ slug: "new-thing", title: "New Thing" })
      );
    });

    it("cleans thumbnail and image URLs before saving", async () => {
      await createProject(
        buildProjectInput({
          thumbnail: "https://cdn.jsdelivr.net/thumb.png",
          images: [
            "https://cdn.jsdelivr.net/a.png",
            "https://cdn.jsdelivr.net/b.png",
          ],
        })
      );

      const saved = dbMock.lastChain("insert").values.mock.calls[0]?.[0];
      expect(saved.thumbnail).toBe("https://cdn.jsdelivr.net/thumb.png");
      expect(saved.images).toEqual([
        "https://cdn.jsdelivr.net/a.png",
        "https://cdn.jsdelivr.net/b.png",
      ]);
    });

    it.each([
      ["empty strings", ""],
      ["nulls", null],
    ])("stores optional URLs given as %s as NULL", async (_label, value) => {
      await createProject(
        buildProjectInput({ liveUrl: value, githubUrl: value })
      );

      const saved = dbMock.lastChain("insert").values.mock.calls[0]?.[0];
      expect(saved.liveUrl).toBeNull();
      expect(saved.githubUrl).toBeNull();
    });

    it("never persists fields outside the schema (no mass assignment)", async () => {
      await createProject({ ...buildProjectInput(), id: 999, isAdmin: true });

      const saved = dbMock.lastChain("insert").values.mock.calls[0]?.[0];
      expect(saved).not.toHaveProperty("id");
      expect(saved).not.toHaveProperty("isAdmin");
    });

    it("returns field errors and writes nothing when validation fails", async () => {
      const result = await createProject(
        buildProjectInput({ slug: "Bad Slug", title: "", techStack: [] })
      );

      expect(result).toEqual({
        error: expect.objectContaining({
          slug: ["Slug must be lowercase with hyphens only"],
          title: ["Title is required"],
          techStack: ["At least one tech is required"],
        }),
      });
      expect(dbMock.db.insert).not.toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it.each([null, undefined, "string", 42, []])(
      "rejects the non-object payload %j",
      async (payload) => {
        const result = await createProject(payload);
        expect(result).toHaveProperty("error");
        expect(dbMock.db.insert).not.toHaveBeenCalled();
      }
    );

    it("revalidates caches after creating", async () => {
      await createProject(buildProjectInput());
      expect(revalidateTag).toHaveBeenCalledWith("projects", "default");
      expect(revalidatedPaths()).toEqual(["/admin", "/projects", "/"]);
    });

    it("lets database errors (e.g. duplicate slug) reach the caller", async () => {
      dbMock.queueError(
        "insert",
        new Error("duplicate key value violates unique constraint")
      );
      await expect(createProject(buildProjectInput())).rejects.toThrow(
        /duplicate key/
      );
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe("updateProject", () => {
    it("updates the project with the given id", async () => {
      const input = buildProjectInput({ slug: "renamed", title: "Renamed" });

      await expect(updateProject(12, input)).resolves.toEqual({
        success: true,
      });

      expect(dbMock.db.update).toHaveBeenCalledWith(projects);
      const chain = dbMock.lastChain("update");
      expect(chain.set).toHaveBeenCalledWith(
        expect.objectContaining({ slug: "renamed", title: "Renamed" })
      );
      expect(chain.where).toHaveBeenCalledWith({
        op: "eq",
        column: projects.id,
        value: 12,
      });
    });

    it("also revalidates the project's own detail page", async () => {
      await updateProject(1, buildProjectInput({ slug: "detail-slug" }));
      expect(revalidatedPaths()).toEqual([
        "/admin",
        "/projects",
        "/projects/detail-slug",
        "/",
      ]);
    });

    it("returns field errors and does not update on invalid input", async () => {
      const result = await updateProject(
        1,
        buildProjectInput({ thumbnail: "nope" })
      );
      expect(result).toEqual({
        error: expect.objectContaining({ thumbnail: ["Must be a valid URL"] }),
      });
      expect(dbMock.db.update).not.toHaveBeenCalled();
    });

    it("nulls out cleared optional URLs", async () => {
      await updateProject(
        1,
        buildProjectInput({ liveUrl: "", githubUrl: null })
      );
      const set = dbMock.lastChain("update").set.mock.calls[0]?.[0];
      expect(set.liveUrl).toBeNull();
      expect(set.githubUrl).toBeNull();
    });
  });

  describe("deleteProject", () => {
    it("deletes by id, revalidates and reports success", async () => {
      await expect(deleteProject(3)).resolves.toEqual({ success: true });

      expect(dbMock.db.delete).toHaveBeenCalledWith(projects);
      expect(dbMock.lastChain("delete").where).toHaveBeenCalledWith({
        op: "eq",
        column: projects.id,
        value: 3,
      });
      expect(revalidateTag).toHaveBeenCalledWith("projects", "default");
      expect(revalidatedPaths()).toEqual(["/admin", "/projects", "/"]);
    });
  });

  // ── Blogs ──────────────────────────────────────────────────────
  describe("createBlog", () => {
    it("inserts a validated blog with a cleaned URL", async () => {
      await expect(
        createBlog(blogInput({ url: "https://medium.com/@me/post" }))
      ).resolves.toEqual({ success: true });

      expect(dbMock.db.insert).toHaveBeenCalledWith(blogs);
      expect(dbMock.lastChain("insert").values).toHaveBeenCalledWith({
        id: "my-post",
        title: expect.any(String),
        url: "https://medium.com/@me/post",
        platform: "Medium",
        date: expect.any(String),
        description: expect.any(String),
        thumbnail: null,
        hide: false,
      });
    });

    it("returns field errors and writes nothing for an invalid blog", async () => {
      const result = await createBlog(blogInput({ url: "not-a-url", id: "" }));
      expect(result).toEqual({
        error: expect.objectContaining({
          url: ["Must be a valid URL"],
          id: ["ID is required"],
        }),
      });
      expect(dbMock.db.insert).not.toHaveBeenCalled();
    });

    it("revalidates the blogs tag and routes", async () => {
      await createBlog(blogInput());
      expect(revalidateTag).toHaveBeenCalledWith("blogs", "default");
      expect(revalidatedPaths()).toEqual(["/admin", "/blogs", "/"]);
    });
  });

  describe("updateBlog", () => {
    it("updates the blog identified by its ORIGINAL id", async () => {
      await updateBlog(
        "original-id",
        blogInput({ id: "ignored-new-id", title: "Edited" })
      );

      const chain = dbMock.lastChain("update");
      expect(chain.where).toHaveBeenCalledWith({
        op: "eq",
        column: blogs.id,
        value: "original-id",
      });
      const set = chain.set.mock.calls[0]?.[0];
      expect(set.title).toBe("Edited");
      // The primary key is never rewritten by an edit.
      expect(set).not.toHaveProperty("id");
    });

    it("returns field errors and does not update on invalid input", async () => {
      const result = await updateBlog("x", blogInput({ platform: "" }));
      expect(result).toEqual({
        error: expect.objectContaining({ platform: ["Platform is required"] }),
      });
      expect(dbMock.db.update).not.toHaveBeenCalled();
    });

    it("revalidates after updating", async () => {
      await updateBlog("x", blogInput());
      expect(revalidatedPaths()).toEqual(["/admin", "/blogs", "/"]);
    });
  });

  describe("deleteBlog", () => {
    it("deletes by id, revalidates and reports success", async () => {
      await expect(deleteBlog("old-post")).resolves.toEqual({ success: true });

      expect(dbMock.db.delete).toHaveBeenCalledWith(blogs);
      expect(dbMock.lastChain("delete").where).toHaveBeenCalledWith({
        op: "eq",
        column: blogs.id,
        value: "old-post",
      });
      expect(revalidateTag).toHaveBeenCalledWith("blogs", "default");
    });
  });
});
