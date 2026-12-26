/**
 * Unit tests for the data layer. The database is a scripted mock
 * (tests/mocks/db.ts); the real queries are covered in
 * tests/integration/lib/data.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { dbMock } from "@/tests/mocks/db";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";
import personalJson from "@/data/personal.json";
import landingJson from "@/data/landing.json";
import usesJson from "@/data/uses.json";
import { projects, blogs } from "@/db/schema";

vi.mock("@/db", () =>
  import("@/tests/mocks/db").then((m) => ({ db: m.dbMock.db }))
);
vi.mock("drizzle-orm", async (importOriginal) =>
  (await import("@/tests/mocks/db")).withInspectableOperators(
    await importOriginal()
  )
);

const envConfigMock = vi.hoisted(() => ({ envConfig: { resumeUrl: "" } }));
vi.mock("@/utils/envConfig", () => envConfigMock);

const data = await import("@/lib/data");

beforeEach(() => {
  dbMock.reset();
  envConfigMock.envConfig.resumeUrl = "";
});

describe("lib/data", () => {
  // ── Static data ────────────────────────────────────────────────
  describe("getPersonalData", () => {
    it("returns the contents of data/personal.json", () => {
      expect(data.getPersonalData()).toEqual(personalJson);
    });

    it("overrides resumeUrl with NEXT_PUBLIC_RESUME_URL when set", () => {
      envConfigMock.envConfig.resumeUrl = "https://cdn.jsdelivr.net/cv.pdf";
      expect(data.getPersonalData().resumeUrl).toBe(
        "https://cdn.jsdelivr.net/cv.pdf"
      );
    });

    it("keeps the JSON resumeUrl when the env var is empty", () => {
      expect(data.getPersonalData().resumeUrl).toBe(personalJson.resumeUrl);
    });

    it("never mutates the imported JSON module", () => {
      envConfigMock.envConfig.resumeUrl = "https://changed.example/cv.pdf";
      data.getPersonalData();
      expect(personalJson.resumeUrl).not.toBe("https://changed.example/cv.pdf");
    });

    it("exposes the navigation used by the navbar", () => {
      const hrefs = data.getPersonalData().navigation.map((n) => n.href);
      expect(hrefs).toEqual(["/", "/projects", "/blogs", "/uses", "/resume"]);
    });
  });

  describe("getLandingData", () => {
    it("returns the contents of data/landing.json", () => {
      expect(data.getLandingData()).toEqual(landingJson);
    });

    it("has the sections the home page renders", () => {
      expect(Object.keys(data.getLandingData()).sort()).toEqual(
        [
          "contact",
          "hero",
          "loop",
          "offTheClock",
          "openSource",
          "questions",
          "statement",
          "work",
          "writing",
        ].sort()
      );
    });
  });

  describe("getUsesData", () => {
    it("returns the contents of data/uses.json", () => {
      expect(data.getUsesData()).toEqual(usesJson);
    });

    it("gives every shelf a unique id, a known icon, and picks", () => {
      const { sections } = data.getUsesData();
      expect(new Set(sections.map((s) => s.id)).size).toBe(sections.length);
      for (const section of sections) {
        expect(["code", "sparkles", "pen", "gamepad", "dumbbell"]).toContain(
          section.icon
        );
        expect(section.items.length).toBeGreaterThan(0);
      }
    });
  });

  // ── Projects ───────────────────────────────────────────────────
  describe("getAllProjects", () => {
    it("queries only visible projects", async () => {
      await data.getAllProjects();

      const chain = dbMock.lastChain("select");
      expect(chain.from).toHaveBeenCalledWith(projects);
      expect(chain.where).toHaveBeenCalledWith({
        op: "eq",
        column: projects.hide,
        value: false,
      });
    });

    it("cleans the thumbnail and image URLs of every project", async () => {
      dbMock.queueResult("select", [
        buildProject({
          thumbnail: ' "https://cdn.jsdelivr.net/t.png" ',
          images: ["'https://cdn.jsdelivr.net/1.png'", ""],
        }),
      ]);

      const [project] = await data.getAllProjects();

      expect(project?.thumbnail).toBe("https://cdn.jsdelivr.net/t.png");
      expect(project?.images).toEqual(["https://cdn.jsdelivr.net/1.png"]);
    });

    it("returns [] when there are no projects", async () => {
      await expect(data.getAllProjects()).resolves.toEqual([]);
    });

    it("propagates database errors to the route's error boundary", async () => {
      dbMock.queueError("select", new Error("connection refused"));
      await expect(data.getAllProjects()).rejects.toThrow("connection refused");
    });
  });

  describe("getFeaturedProjects", () => {
    it("queries featured projects and drops hidden ones", async () => {
      dbMock.queueResult("select", [
        buildProject({ slug: "visible", featured: true }),
        buildProject({ slug: "hidden", featured: true, hide: true }),
      ]);

      const result = await data.getFeaturedProjects();

      expect(dbMock.lastChain("select").where).toHaveBeenCalledWith({
        op: "eq",
        column: projects.featured,
        value: true,
      });
      expect(result.map((p) => p.slug)).toEqual(["visible"]);
    });

    it("cleans URLs of featured projects", async () => {
      dbMock.queueResult("select", [
        buildProject({ featured: true, thumbnail: "'https://x.dev/t.png'" }),
      ]);
      const [project] = await data.getFeaturedProjects();
      expect(project?.thumbnail).toBe("https://x.dev/t.png");
    });

    it("follows work.order, then lists the rest newest first", async () => {
      const [first = "", second = "", third = ""] = landingJson.work.order;
      dbMock.queueResult("select", [
        buildProject({ slug: "older", createdAt: "2027-01-01" }),
        buildProject({ slug: third, createdAt: "2026-12-24" }),
        buildProject({ slug: "newer", createdAt: "2027-02-01" }),
        buildProject({ slug: first, createdAt: "2020-01-01" }),
        buildProject({ slug: second, createdAt: "2026-07-13" }),
      ]);

      const result = await data.getFeaturedProjects();

      expect(result.map((p) => p.slug)).toEqual([
        first,
        second,
        third,
        "newer",
        "older",
      ]);
    });
  });

  describe("getProjectBySlug", () => {
    it("looks up a single project by slug", async () => {
      const project = buildProject({ slug: "kanban" });
      dbMock.queueResult("select", [project]);

      await expect(data.getProjectBySlug("kanban")).resolves.toMatchObject({
        slug: "kanban",
      });

      const chain = dbMock.lastChain("select");
      expect(chain.where).toHaveBeenCalledWith({
        op: "eq",
        column: projects.slug,
        value: "kanban",
      });
      expect(chain.limit).toHaveBeenCalledWith(1);
    });

    it("returns undefined when no project matches", async () => {
      await expect(data.getProjectBySlug("missing")).resolves.toBeUndefined();
    });

    it("returns undefined for a hidden project (no leaking drafts)", async () => {
      dbMock.queueResult("select", [
        buildProject({ slug: "draft", hide: true }),
      ]);
      await expect(data.getProjectBySlug("draft")).resolves.toBeUndefined();
    });

    it("cleans the URLs of the found project", async () => {
      dbMock.queueResult("select", [
        buildProject({ images: [' "https://a.dev/1.png" '] }),
      ]);
      const project = await data.getProjectBySlug("any");
      expect(project?.images).toEqual(["https://a.dev/1.png"]);
    });
  });

  describe("getProjectSlugs", () => {
    it("selects only slug + hide and returns visible slugs", async () => {
      dbMock.queueResult("select", [
        { slug: "a", hide: false },
        { slug: "b", hide: true },
        { slug: "c", hide: false },
      ]);

      await expect(data.getProjectSlugs()).resolves.toEqual(["a", "c"]);
      expect(dbMock.db.select).toHaveBeenCalledWith({
        slug: projects.slug,
        hide: projects.hide,
      });
    });
  });

  describe("getAdjacentProjects", () => {
    const list = [
      buildProject({ slug: "first", createdAt: "2025-03-01" }),
      buildProject({ slug: "middle", createdAt: "2025-02-01" }),
      buildProject({ slug: "last", createdAt: "2025-01-01" }),
    ];

    it("returns both neighbours for a project in the middle", async () => {
      dbMock.queueResult("select", list);
      const { prev, next } = await data.getAdjacentProjects("middle");
      expect(prev?.slug).toBe("first");
      expect(next?.slug).toBe("last");
    });

    it("has no previous project for the first one", async () => {
      dbMock.queueResult("select", list);
      const { prev, next } = await data.getAdjacentProjects("first");
      expect(prev).toBeNull();
      expect(next?.slug).toBe("middle");
    });

    it("has no next project for the last one", async () => {
      dbMock.queueResult("select", list);
      const { prev, next } = await data.getAdjacentProjects("last");
      expect(prev?.slug).toBe("middle");
      expect(next).toBeNull();
    });

    it("returns no neighbours when there is only one project", async () => {
      dbMock.queueResult("select", [buildProject({ slug: "solo" })]);
      await expect(data.getAdjacentProjects("solo")).resolves.toEqual({
        prev: null,
        next: null,
      });
    });

    it("treats an unknown slug as 'before the first project'", async () => {
      // findIndex === -1 → no prev, next is the first project.
      dbMock.queueResult("select", list);
      const { prev, next } = await data.getAdjacentProjects("unknown");
      expect(prev).toBeNull();
      expect(next?.slug).toBe("first");
    });
  });

  // ── Blogs ──────────────────────────────────────────────────────
  describe("getAllBlogs", () => {
    it("queries visible blogs and cleans their URLs", async () => {
      dbMock.queueResult("select", [
        buildBlog({ url: '  "https://medium.com/@me/post"  ' }),
      ]);

      const [blog] = await data.getAllBlogs();

      expect(blog?.url).toBe("https://medium.com/@me/post");
      const chain = dbMock.lastChain("select");
      expect(chain.from).toHaveBeenCalledWith(blogs);
      expect(chain.where).toHaveBeenCalledWith({
        op: "eq",
        column: blogs.hide,
        value: false,
      });
    });
  });

  describe("blog covers", () => {
    it("cleans a stored cover and leaves it off when unset", async () => {
      dbMock.queueResult("select", [
        {
          ...buildBlog({ id: "c" }),
          thumbnail: " 'https://miro.medium.com/c.png' ",
        },
        { ...buildBlog({ id: "n" }), thumbnail: null },
      ]);

      const [covered, plain] = await data.getAllBlogs();

      expect(covered?.thumbnail).toBe("https://miro.medium.com/c.png");
      expect(plain).not.toHaveProperty("thumbnail");
    });
  });

  describe("getBlogById", () => {
    it("returns the blog with a cleaned URL", async () => {
      dbMock.queueResult("select", [
        buildBlog({ id: "post-1", url: "'https://dev.to/me/post'" }),
      ]);

      const blog = await data.getBlogById("post-1");

      expect(blog).toMatchObject({
        id: "post-1",
        url: "https://dev.to/me/post",
      });
      expect(dbMock.lastChain("select").where).toHaveBeenCalledWith({
        op: "eq",
        column: blogs.id,
        value: "post-1",
      });
      expect(dbMock.lastChain("select").limit).toHaveBeenCalledWith(1);
    });

    it("returns undefined when the blog does not exist", async () => {
      await expect(data.getBlogById("nope")).resolves.toBeUndefined();
    });

    it("returns undefined when the blog is hidden", async () => {
      dbMock.queueResult("select", [buildBlog({ id: "draft", hide: true })]);
      await expect(data.getBlogById("draft")).resolves.toBeUndefined();
    });
  });
});
