/**
 * Admin blog management, end to end, verified on /blogs and /blogs/[slug].
 */
import {
  test,
  expect,
  expectEventually,
  uniqueId,
} from "@/tests/e2e/fixtures/test";
import { AdminDashboardPage } from "@/tests/e2e/pages/admin";
import { SEED_BLOGS } from "@/tests/e2e/support/seed";

/** Blogs created by the current test: deleted again afterwards. */
const created: { id: string; title: string }[] = [];

test.afterEach(async ({ page, services }) => {
  const items = created.splice(0);
  if (items.length === 0) return;
  // Delete through the app so cached pages are revalidated, then make sure.
  await new AdminDashboardPage(page)
    .deleteAllIfPresent(items.map((i) => i.title))
    .catch(() => {});
  await services.sql("DELETE FROM blogs WHERE id = ANY($1)", [
    items.map((i) => i.id),
  ]);
});

async function createBlog(dashboard: AdminDashboardPage) {
  const id = uniqueId("e2e-blog");
  const title = `E2E Blog ${id}`;
  created.push({ id, title });
  await dashboard.openNew("Blogs");
  await dashboard.fillBlog({
    id,
    title,
    url: `https://dev.to/e2e/${id}`,
    platform: "Dev.to",
    date: "2026-02-01",
    description: "Written by an E2E test.",
  });
  await dashboard.submit();
  await dashboard.expectModalClosed();
  await expect(dashboard.card(title)).toBeVisible();
  return { id, title };
}

test("lists every blog with its visibility", async ({ page }) => {
  const dashboard = new AdminDashboardPage(page);
  await dashboard.goto();

  await expect(dashboard.sectionHeading("Blogs")).toHaveText(/^Blogs \(\d+\)$/);
  for (const blog of SEED_BLOGS) {
    await expect(
      dashboard
        .card(blog.title)
        .getByText(blog.hide ? "HIDDEN" : "LIVE", { exact: true })
    ).toBeVisible();
  }
});

test("creates a blog and publishes it on /blogs and its own page", async ({
  page,
  services,
}) => {
  const dashboard = new AdminDashboardPage(page);
  await dashboard.goto();
  const { id, title } = await createBlog(dashboard);

  const [row] = await services.sql("SELECT * FROM blogs WHERE id = $1", [id]);
  expect(row).toMatchObject({
    title,
    platform: "Dev.to",
    url: `https://dev.to/e2e/${id}`,
    date: "2026-02-01",
    hide: false,
  });

  await expectEventually(page, "/blogs", async () => {
    const card = page.getByRole("link", {
      name: `Read article: ${title} on Dev.to`,
    });
    await expect(card).toHaveAttribute("href", `https://dev.to/e2e/${id}`);
  });

  await page.goto(`/blogs/${id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: title })
  ).toBeVisible();
  await expect(page.locator("#read-external-blog-btn")).toHaveAttribute(
    "href",
    `https://dev.to/e2e/${id}`
  );
});

test("validates required blog fields on the server", async ({
  page,
  services,
}) => {
  const dashboard = new AdminDashboardPage(page);
  await dashboard.goto();

  await dashboard.openNew("Blogs");
  await dashboard.fillBlog({ url: "not-a-url" });
  await dashboard.submit();

  await expect(dashboard.modal).toBeVisible();
  expect(
    await services.sql("SELECT 1 FROM blogs WHERE url = 'not-a-url'")
  ).toHaveLength(0);
});

test("edits, hides and deletes a blog", async ({ page, services }) => {
  const dashboard = new AdminDashboardPage(page);
  await dashboard.goto();
  const { id, title } = await createBlog(dashboard);

  // Edit: the id is the primary key and stays the same.
  const renamed = `${title} v2`;
  created[created.length - 1]!.title = renamed;
  await dashboard.edit(title);
  await dashboard.fillBlog({ title: renamed, platform: "Hashnode" });
  await dashboard.submit();
  await dashboard.expectModalClosed();
  await expect(dashboard.card(renamed)).toBeVisible();
  expect(
    await services.sql("SELECT title, platform FROM blogs WHERE id = $1", [id])
  ).toEqual([{ title: renamed, platform: "Hashnode" }]);
  await expectEventually(page, "/blogs", async () => {
    await expect(
      page.getByRole("link", { name: `Read article: ${renamed} on Hashnode` })
    ).toBeVisible();
  });

  // Hide
  await dashboard.goto();
  await dashboard.toggle(renamed);
  await expect(dashboard.card(renamed).getByText("HIDDEN")).toBeVisible();
  await expectEventually(page, "/blogs", async () => {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(renamed)).toHaveCount(0);
  });

  // Delete
  await dashboard.goto();
  await dashboard.delete(renamed);
  await expect(dashboard.card(renamed)).toHaveCount(0);
  expect(
    await services.sql("SELECT 1 FROM blogs WHERE id = $1", [id])
  ).toHaveLength(0);
});
