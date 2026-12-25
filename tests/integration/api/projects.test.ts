/**
 * Integration: /api/projects and /api/projects/[slug] route handlers run
 * against a real in-memory Postgres seeded through the Drizzle schema.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { GET as getProjects } from "@/app/api/projects/route";
import { GET as getProjectBySlug } from "@/app/api/projects/[slug]/route";
import { getTestDb, seedProjects, type TestDb } from "@/tests/helpers/test-db";
import { getRequest, readJson, routeParams } from "@/tests/helpers/http";
import { buildProject, projectCatalog } from "@/tests/fixtures/projects";
import type { Project } from "@/types";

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

describe("GET /api/projects", () => {
  it("returns an empty array when there are no projects", async () => {
    const res = await getProjects();
    expect(res.status).toBe(200);
    expect(await readJson(res)).toEqual([]);
  });

  it("returns every visible project and leaves hidden ones out", async () => {
    await seedProjects(testDb.db, projectCatalog);

    const body = await readJson<Project[]>(await getProjects());

    expect(body.map((p) => p.slug).sort()).toEqual(
      projectCatalog
        .filter((p) => !p.hide)
        .map((p) => p.slug)
        .sort()
    );
    expect(body.map((p) => p.slug)).not.toContain("secret-prototype");
  });

  it("cleans quoted / padded URLs stored in the database", async () => {
    await seedProjects(testDb.db, [
      buildProject({
        slug: "dirty-urls",
        thumbnail: '  "https://cdn.jsdelivr.net/thumb.png"  ',
        images: [
          " 'https://cdn.jsdelivr.net/1.png' ",
          "",
          '"https://cdn.jsdelivr.net/2.png"',
        ],
      }),
    ]);

    const [project] = await readJson<Project[]>(await getProjects());

    expect(project?.thumbnail).toBe("https://cdn.jsdelivr.net/thumb.png");
    expect(project?.images).toEqual([
      "https://cdn.jsdelivr.net/1.png",
      "https://cdn.jsdelivr.net/2.png",
    ]);
  });

  it("round-trips jsonb arrays and nullable URL columns", async () => {
    await seedProjects(testDb.db, [
      buildProject({
        slug: "no-links",
        liveUrl: null,
        githubUrl: null,
        techStack: ["Rust", "WASM", "Tauri"],
        highlights: ["Tiny binary"],
      }),
    ]);

    const [project] = await readJson<Project[]>(await getProjects());

    expect(project).toMatchObject({
      liveUrl: null,
      githubUrl: null,
      techStack: ["Rust", "WASM", "Tauri"],
      highlights: ["Tiny binary"],
    });
    expect(typeof project?.id).toBe("number");
  });
});

describe("GET /api/projects/[slug]", () => {
  it("returns the matching project", async () => {
    await seedProjects(testDb.db, projectCatalog);

    const res = await getProjectBySlug(
      getRequest("/api/projects/kanban-board"),
      routeParams({ slug: "kanban-board" })
    );

    expect(res.status).toBe(200);
    const body = await readJson<Project>(res);
    expect(body.title).toBe("Kanban Board");
    expect(body.category).toBe("react-js");
  });

  it("returns 404 for an unknown slug", async () => {
    await seedProjects(testDb.db, projectCatalog);

    const res = await getProjectBySlug(
      getRequest("/api/projects/nope"),
      routeParams({ slug: "nope" })
    );

    expect(res.status).toBe(404);
    expect(await readJson(res)).toEqual({ error: "Project not found" });
  });

  it("answers a hidden project exactly like an unknown one", async () => {
    await seedProjects(testDb.db, projectCatalog);

    const res = await getProjectBySlug(
      getRequest("/api/projects/secret-prototype"),
      routeParams({ slug: "secret-prototype" })
    );

    expect(res.status).toBe(404);
    expect(await readJson(res)).toEqual({ error: "Project not found" });
  });

  it("cleans the URLs of the returned project", async () => {
    await seedProjects(testDb.db, [
      buildProject({
        slug: "messy",
        thumbnail: "'https://cdn.statically.io/t.png'",
        images: ['"https://cdn.statically.io/a.png"'],
      }),
    ]);

    const body = await readJson<Project>(
      await getProjectBySlug(
        getRequest("/api/projects/messy"),
        routeParams({ slug: "messy" })
      )
    );

    expect(body.thumbnail).toBe("https://cdn.statically.io/t.png");
    expect(body.images).toEqual(["https://cdn.statically.io/a.png"]);
  });
});
