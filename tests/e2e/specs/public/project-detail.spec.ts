/**
 * /projects/[slug]: content, links, the media gallery lightbox, and 404s.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import { hiddenProject, seedProject } from "@/tests/e2e/support/seed";

const orbit = seedProject("orbit-analytics");

test.describe("a fully populated project", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`/projects/${orbit.slug}`);
  });

  test("renders title, metadata, description, highlights and tech stack", async ({
    page,
  }) => {
    await expect(page).toHaveTitle(`${orbit.title} | Priyanshu Gupta`);
    await expect(
      page.getByRole("heading", { level: 1, name: orbit.title })
    ).toBeVisible();

    for (const paragraph of orbit.longDescription.split("\n\n")) {
      await expect(page.getByText(paragraph)).toBeVisible();
    }
    for (const highlight of orbit.highlights) {
      await expect(page.getByText(highlight)).toBeVisible();
    }
    for (const tech of orbit.techStack) {
      await expect(
        page.locator("#project-detail").getByText(tech, { exact: true }).first()
      ).toBeVisible();
    }
    await expect(
      page.getByAltText(`Main screenshot for ${orbit.title}`)
    ).toBeVisible();
    await expect(
      page.locator("#project-detail header").getByText("Favorite", {
        exact: true,
      })
    ).toBeVisible();
  });

  test("live demo and source links open in a new tab", async ({ page }) => {
    const live = page.locator("#project-live-link");
    await expect(live).toHaveAttribute("href", orbit.liveUrl!);
    await expect(live).toHaveAttribute("target", "_blank");
    await expect(live).toHaveAccessibleName(`View live demo of ${orbit.title}`);

    const source = page.locator("#project-github-link");
    await expect(source).toHaveAttribute("href", orbit.githubUrl!);
    await expect(source).toHaveAccessibleName(
      `View source code of ${orbit.title} on GitHub`
    );
  });

  test("embeds SoftwareApplication and breadcrumb structured data", async ({
    page,
  }) => {
    const data = (
      await page.locator('script[type="application/ld+json"]').allTextContents()
    ).map((t) => JSON.parse(t));
    const types = data.flatMap((d) => d["@type"]);
    expect(types).toContain("BreadcrumbList");
    const app = data.find(
      (d) => d.name === orbit.title && d["@type"] !== "BreadcrumbList"
    );
    expect(app).toMatchObject({ codeRepository: orbit.githubUrl });
  });

  test("the gallery opens a lightbox that pages with buttons and the keyboard", async ({
    page,
  }) => {
    const total = orbit.images.length;
    const thumbs = page.getByAltText(
      new RegExp(`^${orbit.title} screenshot \\d+$`)
    );
    await expect(thumbs).toHaveCount(total);

    // The hover overlay sits on top of the image; the click still reaches
    // the thumbnail's click handler (the overlay is inside it).
    await thumbs.first().click({ force: true });
    const close = page.getByRole("button", { name: "Close lightbox" });
    await expect(close).toBeVisible();
    const counter = page.getByText(new RegExp(`^01 /\\s*0?${total}$`));
    await expect(counter).toBeVisible();

    await page.getByRole("button", { name: "Next screenshot" }).click();
    await expect(page.getByText(new RegExp(`^02 /`))).toBeVisible();

    await page.keyboard.press("ArrowRight");
    await expect(page.getByText(new RegExp(`^03 /`))).toBeVisible();

    // Wraps around at the end.
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText(new RegExp(`^01 /`))).toBeVisible();

    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText(new RegExp(`^03 /`))).toBeVisible();
    await page.getByRole("button", { name: "Previous screenshot" }).click();
    await expect(page.getByText(new RegExp(`^02 /`))).toBeVisible();

    // The page behind does not scroll while the lightbox is open.
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden"
    );

    await page.keyboard.press("Escape");
    await expect(close).toBeHidden();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe(
      "hidden"
    );
  });

  test("the lightbox closes with its close button", async ({ page }) => {
    await page
      .getByAltText(`${orbit.title} screenshot 2`)
      .click({ force: true });
    await expect(page.getByText(/^02 \//)).toBeVisible();
    await page.getByRole("button", { name: "Close lightbox" }).click();
    await expect(
      page.getByRole("button", { name: "Close lightbox" })
    ).toBeHidden();
  });

  test("the back button returns to the previous page", async ({ page }) => {
    await page.goto("/projects");
    await page
      .getByRole("link", { name: `View project: ${orbit.title}` })
      .click();
    await expect(page).toHaveURL(new RegExp(`/projects/${orbit.slug}$`));

    await page.getByRole("button", { name: "Go back" }).click();
    await expect(page).toHaveURL(/\/projects$/);
  });
});

test("a project without links or screenshots hides those sections", async ({
  page,
}) => {
  const kanban = seedProject("kanban-flow");
  await page.goto(`/projects/${kanban.slug}`);

  await expect(
    page.getByRole("heading", { level: 1, name: kanban.title })
  ).toBeVisible();
  await expect(page.locator("#project-live-link")).toHaveCount(0);
  await expect(page.locator("#project-github-link")).toHaveCount(0);
  await expect(page.getByAltText(/screenshot \d+$/)).toHaveCount(0);
});

test("a project with only a source link shows just that link", async ({
  page,
}) => {
  await page.goto("/projects/pulse-fitness");
  await expect(page.locator("#project-github-link")).toBeVisible();
  await expect(page.locator("#project-live-link")).toHaveCount(0);
});

for (const [label, slug] of [
  ["a hidden project", hiddenProject.slug],
  ["an unknown slug", "does-not-exist"],
] as const) {
  test(`${label} shows the project 404 page and is not indexed`, async ({
    page,
  }) => {
    await page.goto(`/projects/${slug}`);

    // The route has a loading.tsx, so the response is already streaming
    // (HTTP 200) when notFound() runs. Next marks the page noindex instead.
    await expect(
      page.locator('meta[name="robots"][content="noindex"]').first()
    ).toBeAttached();
    await expect(
      page.getByRole("heading", { level: 1, name: "Project Not Found" })
    ).toBeVisible();
    await page.locator("#not-found-back").click();
    await expect(page).toHaveURL(/\/projects$/);
  });
}
