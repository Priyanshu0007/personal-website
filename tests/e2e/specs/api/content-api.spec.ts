/**
 * Public JSON API routes, exercised over HTTP against the running server.
 *
 * KNOWN BUG: the API routes query the database directly and do not filter
 * out hidden content (`hide = true`), unlike the pages, which use lib/data.ts.
 * The tests below that describe the intended behaviour are marked
 * `test.fail()`. When the routes are fixed, Playwright reports them as
 * "unexpectedly passed"; then remove the `test.fail()` lines.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import {
  hiddenBlog,
  hiddenProject,
  SEED_GITHUB,
  visibleBlogs,
  visibleProjects,
} from "@/tests/e2e/support/seed";
import type { OpenSourceStats } from "@/types";

interface ApiProject {
  slug: string;
  title: string;
  hide: boolean;
  thumbnail: string;
  images: string[];
}
interface ApiBlog {
  id: string;
  hide: boolean;
}

const knownBug = (description: string) => {
  test.fail();
  test.info().annotations.push({ type: "known-bug", description });
};

test.describe("GET /api/projects", () => {
  test("returns JSON with every visible project", async ({ request }) => {
    const res = await request.get("/api/projects");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");

    const projects = (await res.json()) as ApiProject[];
    for (const p of visibleProjects) {
      expect(projects.map((x) => x.slug)).toContain(p.slug);
    }
    for (const p of projects) {
      expect(p.thumbnail).toMatch(/^https:\/\//);
      expect(Array.isArray(p.images)).toBe(true);
    }
  });

  test("does not expose hidden projects", async ({ request }) => {
    knownBug("/api/projects returns projects with hide = true");
    const projects = (await (
      await request.get("/api/projects")
    ).json()) as ApiProject[];
    expect(projects.map((p) => p.slug)).not.toContain(hiddenProject.slug);
  });
});

test.describe("GET /api/projects/[slug]", () => {
  test("returns one project by slug", async ({ request }) => {
    const res = await request.get("/api/projects/orbit-analytics");
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({
      slug: "orbit-analytics",
      title: "Orbit Analytics",
    });
  });

  test("returns 404 JSON for an unknown slug", async ({ request }) => {
    const res = await request.get("/api/projects/does-not-exist");
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ error: "Project not found" });
  });

  test("returns 404 for a hidden project", async ({ request }) => {
    knownBug("/api/projects/[slug] returns hidden projects");
    const res = await request.get(`/api/projects/${hiddenProject.slug}`);
    expect(res.status()).toBe(404);
  });
});

test.describe("GET /api/blogs", () => {
  test("returns every visible blog", async ({ request }) => {
    const res = await request.get("/api/blogs");
    expect(res.status()).toBe(200);
    const blogs = (await res.json()) as ApiBlog[];
    for (const b of visibleBlogs)
      expect(blogs.map((x) => x.id)).toContain(b.id);
  });

  test("does not expose hidden blogs", async ({ request }) => {
    knownBug("/api/blogs returns blogs with hide = true");
    const blogs = (await (await request.get("/api/blogs")).json()) as ApiBlog[];
    expect(blogs.map((b) => b.id)).not.toContain(hiddenBlog.id);
  });
});

test.describe("GET /api/home", () => {
  test("returns featured projects and the latest blogs", async ({
    request,
  }) => {
    const res = await request.get("/api/home");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as {
      projects: ApiProject[];
      blogs: ApiBlog[];
    };
    expect(body.projects.map((p) => p.slug)).toEqual(
      expect.arrayContaining(
        visibleProjects.filter((p) => p.featured).map((p) => p.slug)
      )
    );
    expect(body.blogs.length).toBeLessThanOrEqual(3);
  });

  test("does not feature hidden projects", async ({ request }) => {
    knownBug("/api/home features projects with hide = true");
    const body = (await (await request.get("/api/home")).json()) as {
      projects: ApiProject[];
    };
    expect(body.projects.map((p) => p.slug)).not.toContain(hiddenProject.slug);
  });
});

test.describe("POST /api/auth/send-otp", () => {
  test("refuses an address that is not an admin", async ({
    request,
    services,
  }) => {
    const email = "stranger@e2e.test";
    const res = await request.post("/api/auth/send-otp", { data: { email } });

    expect(res.status()).toBe(403);
    expect(await res.json()).toEqual({ error: "Email not authorized" });
    expect(await services.emails({ to: email })).toHaveLength(0);
  });
});

test.describe("mutations are not exposed as API routes", () => {
  for (const method of ["POST", "PUT", "DELETE"] as const) {
    test(`${method} /api/projects is not allowed`, async ({ request }) => {
      const res = await request.fetch("/api/projects", { method });
      expect(res.status()).toBe(405);
    });
  }
});

test("GET /api/open-source summarises the owner's merged pull requests", async ({
  request,
}) => {
  const res = await request.get("/api/open-source");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as OpenSourceStats;

  expect(body.mergedPrs).toBe(SEED_GITHUB.merged.length);
  expect(body.openedPrs).toBe(SEED_GITHUB.openedPrs);
  expect(body.repos).toEqual([
    { repo: "acme/ui-kit", merged: 2 },
    { repo: "shaders/gpu-kit", merged: 1 },
  ]);
  expect(body.recent.map((pr) => pr.mergedAt)).toEqual(
    [...SEED_GITHUB.merged]
      .map((pr) => pr.closedAt)
      .sort()
      .reverse()
  );
});
