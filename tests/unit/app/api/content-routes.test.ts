/**
 * Unit tests for the read-only content API routes. The database is mocked, so
 * these focus on response shape, URL cleaning and error handling. Real
 * queries are covered in tests/integration/api/*.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { dbMock } from "@/tests/mocks/db";
import { projects, blogs } from "@/db/schema";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";
import { getRequest, readJson, routeParams } from "@/tests/helpers/http";
import { GET as getProjects } from "@/app/api/projects/route";
import { GET as getProjectBySlug } from "@/app/api/projects/[slug]/route";
import { GET as getBlogs } from "@/app/api/blogs/route";
import { GET as getHome } from "@/app/api/home/route";

vi.mock("@/db", () =>
  import("@/tests/mocks/db").then((m) => ({ db: m.dbMock.db }))
);
vi.mock("drizzle-orm", async (importOriginal) =>
  (await import("@/tests/mocks/db")).withInspectableOperators(
    await importOriginal()
  )
);

const visible = (column: unknown) => ({ op: "eq", column, value: false });

beforeEach(() => {
  dbMock.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/projects", () => {
  it("returns the visible projects with cleaned URLs", async () => {
    dbMock.queueResult("select", [
      buildProject({
        slug: "a",
        thumbnail: '"https://x.dev/a.png"',
        images: ["'https://x.dev/1.png'"],
      }),
      buildProject({ slug: "b" }),
    ]);

    const res = await getProjects();
    const body =
      await readJson<{ slug: string; thumbnail: string; images: string[] }[]>(
        res
      );

    expect(res.status).toBe(200);
    expect(body.map((p) => p.slug)).toEqual(["a", "b"]);
    expect(body[0]?.thumbnail).toBe("https://x.dev/a.png");
    expect(body[0]?.images).toEqual(["https://x.dev/1.png"]);
    const chain = dbMock.lastChain("select");
    expect(chain.from).toHaveBeenCalledWith(projects);
    expect(chain.where).toHaveBeenCalledWith(visible(projects.hide));
  });

  it("responds 500 with a safe message when the database fails", async () => {
    dbMock.queueError("select", new Error("password authentication failed"));

    const res = await getProjects();

    expect(res.status).toBe(500);
    expect(await readJson(res)).toEqual({ error: "Failed to fetch projects" });
    expect(console.error).toHaveBeenCalled();
  });
});

describe("GET /api/projects/[slug]", () => {
  it("looks a visible project up by slug", async () => {
    dbMock.queueResult("select", [buildProject({ slug: "kanban" })]);

    const res = await getProjectBySlug(
      getRequest("/api/projects/kanban"),
      routeParams({ slug: "kanban" })
    );

    expect(res.status).toBe(200);
    expect(await readJson(res)).toMatchObject({ slug: "kanban" });
    const chain = dbMock.lastChain("select");
    expect(chain.where).toHaveBeenCalledWith({
      op: "and",
      conditions: [
        { op: "eq", column: projects.slug, value: "kanban" },
        visible(projects.hide),
      ],
    });
    expect(chain.limit).toHaveBeenCalledWith(1);
  });

  it("responds 404 when no project matches", async () => {
    const res = await getProjectBySlug(
      getRequest("/api/projects/x"),
      routeParams({ slug: "x" })
    );
    expect(res.status).toBe(404);
    expect(await readJson(res)).toEqual({ error: "Project not found" });
  });

  it("responds 404 when the driver returns a sparse first row", async () => {
    dbMock.queueResult("select", [undefined]);
    const res = await getProjectBySlug(
      getRequest("/api/projects/x"),
      routeParams({ slug: "x" })
    );
    expect(res.status).toBe(404);
  });

  it("responds 500 when the database fails", async () => {
    dbMock.queueError("select", new Error("timeout"));
    const res = await getProjectBySlug(
      getRequest("/api/projects/x"),
      routeParams({ slug: "x" })
    );
    expect(res.status).toBe(500);
    expect(await readJson(res)).toEqual({
      error: "Failed to fetch project detail",
    });
  });
});

describe("GET /api/blogs", () => {
  it("returns the visible blogs with cleaned URLs", async () => {
    dbMock.queueResult("select", [
      buildBlog({ id: "p", url: "  'https://dev.to/p'  " }),
    ]);

    const res = await getBlogs();

    expect(res.status).toBe(200);
    expect(await readJson(res)).toEqual([
      expect.objectContaining({ id: "p", url: "https://dev.to/p" }),
    ]);
    const chain = dbMock.lastChain("select");
    expect(chain.from).toHaveBeenCalledWith(blogs);
    expect(chain.where).toHaveBeenCalledWith(visible(blogs.hide));
  });

  it("responds 500 when the database fails", async () => {
    dbMock.queueError("select", new Error("boom"));
    const res = await getBlogs();
    expect(res.status).toBe(500);
    expect(await readJson(res)).toEqual({ error: "Failed to fetch blogs" });
  });
});

describe("GET /api/home", () => {
  it("returns up to 6 visible featured projects and 3 visible blogs", async () => {
    dbMock.queueResult(
      "select",
      [buildProject({ featured: true, thumbnail: '"https://x.dev/t.png"' })],
      [buildBlog({ url: "'https://medium.com/a'" })]
    );

    const res = await getHome();
    const body = await readJson<{
      projects: { thumbnail: string }[];
      blogs: { url: string }[];
    }>(res);

    expect(res.status).toBe(200);
    expect(body.projects[0]?.thumbnail).toBe("https://x.dev/t.png");
    expect(body.blogs[0]?.url).toBe("https://medium.com/a");

    const [projectQuery, blogQuery] = dbMock.chains.select;
    expect(projectQuery?.where).toHaveBeenCalledWith({
      op: "and",
      conditions: [
        { op: "eq", column: projects.featured, value: true },
        visible(projects.hide),
      ],
    });
    expect(projectQuery?.limit).toHaveBeenCalledWith(6);
    expect(blogQuery?.from).toHaveBeenCalledWith(blogs);
    expect(blogQuery?.where).toHaveBeenCalledWith(visible(blogs.hide));
    expect(blogQuery?.limit).toHaveBeenCalledWith(3);
  });

  it("returns empty lists when there is no content", async () => {
    const body = await readJson(await getHome());
    expect(body).toEqual({ projects: [], blogs: [] });
  });

  it("responds 500 when either query fails", async () => {
    dbMock.queueResult("select", []);
    dbMock.queueError("select", new Error("blogs table missing"));

    const res = await getHome();

    expect(res.status).toBe(500);
    expect(await readJson(res)).toEqual({ error: "Failed to fetch home data" });
  });
});
