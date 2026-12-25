/**
 * Admin project management, end to end: dashboard → Server Action → database
 * → revalidated public pages. Every test creates its own uniquely named
 * project and removes it afterwards; seeded projects are never modified.
 */
import {
  test,
  expect,
  expectEventually,
  uniqueId,
} from "@/tests/e2e/fixtures/test";
import { AdminDashboardPage } from "@/tests/e2e/pages/admin";
import { hiddenProject, SEED_PROJECTS } from "@/tests/e2e/support/seed";

/** Projects created by the current test: deleted again afterwards. */
const created: { slug: string; title: string }[] = [];

test.afterEach(async ({ page, services }) => {
  const items = created.splice(0);
  if (items.length === 0) return;
  // Delete through the app so cached pages are revalidated…
  await new AdminDashboardPage(page)
    .deleteAllIfPresent(items.map((i) => i.title))
    .catch(() => {});
  // …and make sure nothing is left behind if that failed.
  await services.sql("DELETE FROM projects WHERE slug = ANY($1)", [
    items.map((i) => i.slug),
  ]);
});

/** Creates a project through the dashboard and returns its slug and title. */
async function createProject(
  dashboard: AdminDashboardPage,
  overrides: Parameters<AdminDashboardPage["fillProject"]>[0] = {}
) {
  const slug = overrides.slug ?? uniqueId("e2e-project");
  const title = overrides.title ?? `E2E ${slug}`;
  created.push({ slug, title });
  await dashboard.openNew("Projects");
  await dashboard.fillProject({
    title,
    slug,
    category: "react-js",
    description: "Created by an E2E test.",
    longDescription: "First paragraph.\n\nSecond paragraph.",
    thumbnail: "https://cdn.jsdelivr.net/gh/e2e/assets/new-thumb.png",
    techStack: ["Svelte"],
    createdAt: "2026-01-15",
    ...overrides,
  });
  await dashboard.submit();
  await dashboard.expectModalClosed();
  await expect(dashboard.card(title)).toBeVisible();
  return { slug, title };
}

test.describe("dashboard overview", () => {
  test("lists every project, including hidden ones, with status badges", async ({
    page,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();

    for (const project of SEED_PROJECTS) {
      const card = dashboard.card(project.title);
      await expect(card).toBeVisible();
      await expect(
        card.getByText(project.hide ? "Hidden" : "Live", { exact: true })
      ).toBeVisible();
    }
    await expect(
      dashboard.card(hiddenProject.title).getByText("Hidden")
    ).toBeVisible();
    await expect(dashboard.card("Orbit Analytics")).toContainText("Featured");
    await expect(dashboard.card("Kanban Flow")).not.toContainText("Featured");
  });

  test("the browser back button closes an open form", async ({ page }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    await dashboard.openNew("Projects");

    await page.goBack();

    await dashboard.expectModalClosed();
    await expect(page).toHaveURL(/\/admin$/);
  });
});

test.describe("create", () => {
  test("creates a project with every field and publishes it", async ({
    page,
    services,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();

    const { slug, title } = await createProject(dashboard, {
      category: "next-js",
      techStack: ["Next.js", "Edge", "Postgres"],
      highlights: ["Built in an E2E test", "Zero downtime"],
      images: [
        "https://cdn.jsdelivr.net/gh/e2e/assets/new-1.png",
        "https://cdn.jsdelivr.net/gh/e2e/assets/new-2.png",
      ],
      liveUrl: "https://new.e2e.test",
      githubUrl: "https://github.com/e2e/new",
      featured: true,
      favorite: true,
    });

    await expect(dashboard.card(title)).toContainText("Featured");
    await expect(dashboard.card(title).getByText("Live")).toBeVisible();

    const [row] = await services.sql("SELECT * FROM projects WHERE slug = $1", [
      slug,
    ]);
    expect(row).toMatchObject({
      title,
      category: "next-js",
      tech_stack: ["Next.js", "Edge", "Postgres"],
      highlights: ["Built in an E2E test", "Zero downtime"],
      images: [
        "https://cdn.jsdelivr.net/gh/e2e/assets/new-1.png",
        "https://cdn.jsdelivr.net/gh/e2e/assets/new-2.png",
      ],
      live_url: "https://new.e2e.test",
      github_url: "https://github.com/e2e/new",
      featured: true,
      is_favorite: true,
      hide: false,
      created_at: "2026-01-15",
    });

    // The public listing (newest first) and the detail page pick it up.
    await expectEventually(page, "/projects", async () => {
      await expect(
        page.getByRole("link", { name: `View project: ${title}` })
      ).toBeVisible();
    });
    await expect(
      page.getByRole("link", { name: /^View project:/ }).first()
    ).toHaveAccessibleName(`View project: ${title}`);

    await page.goto(`/projects/${slug}`);
    await expect(
      page.getByRole("heading", { level: 1, name: title })
    ).toBeVisible();
    await expect(page.getByText("Second paragraph.")).toBeVisible();
    await expect(page.getByText("Built in an E2E test")).toBeVisible();
    await expect(page.locator("#project-live-link")).toHaveAttribute(
      "href",
      "https://new.e2e.test"
    );

    // Featured projects appear on the landing page.
    await expectEventually(page, "/", async () => {
      await expect(page.locator("#work").getByText(title)).toBeVisible();
    });
  });

  test("shows validation errors from the server and saves nothing", async ({
    page,
    services,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();

    await dashboard.openNew("Projects");
    await dashboard.submit();

    await expect(dashboard.modal.getByText("Title is required")).toBeVisible();
    await expect(
      dashboard.modal.getByText("At least one tech is required")
    ).toBeVisible();
    await expect(dashboard.modal).toBeVisible();
    expect(
      await services.sql("SELECT 1 FROM projects WHERE title = ''")
    ).toHaveLength(0);
  });

  test("rejects an invalid URL", async ({ page, services }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    const slug = uniqueId("e2e-bad-url");
    created.push({ slug, title: "Bad URL" });

    await dashboard.openNew("Projects");
    await dashboard.fillProject({
      title: "Bad URL",
      slug,
      description: "d",
      longDescription: "l",
      thumbnail: "not a url",
      techStack: ["X"],
    });
    await dashboard.submit();

    await expect(dashboard.modal).toBeVisible();
    await expect(dashboard.modal.getByText(/url/i).last()).toBeVisible();
    expect(
      await services.sql("SELECT 1 FROM projects WHERE slug = $1", [slug])
    ).toHaveLength(0);
  });

  test("cancel discards the form without saving", async ({
    page,
    services,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    const slug = uniqueId("e2e-cancel");

    await dashboard.openNew("Projects");
    await dashboard.fillProject({ title: "Never saved", slug });
    await dashboard.modal.getByRole("button", { name: "Cancel" }).click();

    await dashboard.expectModalClosed();
    await expect(dashboard.card("Never saved")).toHaveCount(0);
    expect(
      await services.sql("SELECT 1 FROM projects WHERE slug = $1", [slug])
    ).toHaveLength(0);
  });
});

test.describe("database constraints", () => {
  test("a duplicate slug is refused and the form says so", async ({
    page,
    services,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();

    await dashboard.openNew("Projects");
    await dashboard.fillProject({
      title: "Duplicate",
      slug: "orbit-analytics",
      description: "d",
      longDescription: "l",
      thumbnail: "https://cdn.jsdelivr.net/gh/e2e/assets/x.png",
      techStack: ["X"],
    });
    await dashboard.submit();

    await expect(dashboard.modal.getByRole("alert")).toContainText(/slug/i);
    await expect(
      dashboard.modal.getByRole("button", { name: "Create Project" })
    ).toBeEnabled();
    const rows = await services.sql(
      "SELECT title FROM projects WHERE slug = 'orbit-analytics'"
    );
    expect(rows).toEqual([{ title: "Orbit Analytics" }]);
  });
});

test.describe("edit, hide and delete", () => {
  test("editing a project updates the dashboard, the database and the detail page", async ({
    page,
    services,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    const { slug, title } = await createProject(dashboard);
    // Render the detail page once so it is cached before the edit.
    await page.goto(`/projects/${slug}`);
    await expect(
      page.getByRole("heading", { level: 1, name: title })
    ).toBeVisible();
    await dashboard.goto();

    const renamed = `${title} (renamed)`;
    created[created.length - 1]!.title = renamed;
    await dashboard.edit(title);
    await expect(
      dashboard.modal.getByPlaceholder("My Awesome Project")
    ).toHaveValue(title);
    await expect(
      dashboard.modal.getByPlaceholder("my-awesome-project")
    ).toHaveValue(slug);
    await dashboard.fillProject({
      title: renamed,
      techStack: ["Rust"],
      featured: true,
    });
    await dashboard.submit();

    await dashboard.expectModalClosed();
    await expect(dashboard.card(renamed)).toContainText("Featured");
    const [row] = await services.sql(
      "SELECT title, tech_stack, featured FROM projects WHERE slug = $1",
      [slug]
    );
    expect(row).toEqual({
      title: renamed,
      tech_stack: ["Svelte", "Rust"],
      featured: true,
    });

    await expectEventually(page, `/projects/${slug}`, async () => {
      await expect(
        page.getByRole("heading", { level: 1, name: renamed })
      ).toBeVisible();
    });
    await expect(page.getByText("Rust", { exact: true })).toBeVisible();
  });

  test("editing a project redraws its share image", async ({
    page,
    request,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    const { slug, title } = await createProject(dashboard);
    const shareImage = async () => {
      const res = await request.get(`/projects/${slug}/opengraph-image`);
      expect(res.status()).toBe(200);
      return (await res.body()).toString("base64");
    };
    // Draw it once, so there is a cached copy to throw away.
    const before = await shareImage();
    expect(await shareImage()).toBe(before);

    const renamed = `Renamed ${title}`;
    created[created.length - 1]!.title = renamed;
    await dashboard.edit(title);
    await dashboard.fillProject({ title: renamed });
    await dashboard.submit();
    await dashboard.expectModalClosed();

    await expect.poll(shareImage).not.toBe(before);
  });

  test("hiding a project removes it from the public site; showing it restores it", async ({
    page,
    request,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    const { slug, title } = await createProject(dashboard);
    const link = page.getByRole("link", { name: `View project: ${title}` });
    // Cache the detail page, so hiding has something to throw away.
    expect((await request.get(`/projects/${slug}`)).status()).toBe(200);

    await dashboard.toggle(title);
    await expect(dashboard.card(title).getByText("Hidden")).toBeVisible();
    // The very next visitor must not get the cached copy: no retries here.
    expect((await request.get(`/projects/${slug}`)).status()).toBe(404);
    await expectEventually(page, "/projects", async () => {
      await expect(
        page.getByRole("heading", { name: "All Projects" })
      ).toBeVisible();
      await expect(link).toHaveCount(0);
    });
    await expectEventually(page, `/projects/${slug}`, async () => {
      await expect(
        page.getByRole("heading", { name: "Project Not Found" })
      ).toBeVisible();
    });

    await dashboard.goto();
    await dashboard.toggle(title);
    await expect(dashboard.card(title).getByText("Live")).toBeVisible();
    await expectEventually(page, "/projects", async () => {
      await expect(link).toBeVisible();
    });
  });

  test("deleting asks for confirmation; dismissing keeps the project", async ({
    page,
    services,
  }) => {
    const dashboard = new AdminDashboardPage(page);
    await dashboard.goto();
    const { slug, title } = await createProject(dashboard);

    await dashboard.delete(title, { confirm: false });
    await expect(dashboard.card(title)).toBeVisible();
    expect(
      await services.sql("SELECT 1 FROM projects WHERE slug = $1", [slug])
    ).toHaveLength(1);

    await dashboard.delete(title);
    await expect(dashboard.card(title)).toHaveCount(0);
    expect(
      await services.sql("SELECT 1 FROM projects WHERE slug = $1", [slug])
    ).toHaveLength(0);

    await expectEventually(page, `/projects/${slug}`, async () => {
      await expect(
        page.getByRole("heading", { name: "Project Not Found" })
      ).toBeVisible();
    });
  });
});
