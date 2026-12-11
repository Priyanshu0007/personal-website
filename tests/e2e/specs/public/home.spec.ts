/**
 * Landing page: every section renders from landing.json and the database,
 * and its calls to action lead to the right places.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import landing from "@/data/landing.json";
import personal from "@/data/personal.json";
import {
  hiddenProject,
  visibleBlogs,
  visibleProjects,
} from "@/tests/e2e/support/seed";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("has the site title and a single h1 built from the hero copy", async ({
  page,
}) => {
  await expect(page).toHaveTitle(personal.seo.title);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toContainText(landing.hero.headlineLead);
  // Screen readers get every rotating word once.
  await expect(h1).toContainText(landing.hero.rotatingWords.join(", "));
});

test("hero shows the greeting, summary and the band labels", async ({
  page,
}) => {
  const hero = page.locator("#hero");
  await expect(hero.getByText(landing.hero.eyebrow)).toBeVisible();
  await expect(hero.getByText(landing.hero.summary)).toBeVisible();
  for (const item of landing.hero.meta) {
    await expect(hero.getByText(item.value, { exact: true })).toBeVisible();
  }
});

test("the hero mosaic is a decorative picture", async ({ page }) => {
  const mosaic = page.locator("#hero .mosaic");
  await expect(mosaic).toBeVisible();
  await expect(mosaic).toHaveAttribute("aria-hidden", "true");
  // Without WebGPU (headless CI) the server-rendered SVG stays the picture.
  await expect(mosaic.locator("svg.mosaic-still").first()).toBeAttached();
});

test("primary call to action scrolls to the selected work", async ({
  page,
}) => {
  await page.locator("#hero-cta-primary").click();
  await expect(page).toHaveURL(/#work$/);
  await expect(page.locator("#work h2")).toBeInViewport();
});

test("secondary call to action scrolls to the contact section", async ({
  page,
}) => {
  await page.locator("#hero-cta-secondary").click();
  await expect(page).toHaveURL(/#contact$/);
  await expect(page.locator("#contact")).toBeInViewport();
});

test("about section shows the statement and every proof number", async ({
  page,
}) => {
  const about = page.locator("#about");
  await expect(about.getByText(landing.statement.eyebrow)).toBeVisible();
  for (const item of landing.proof) {
    await expect(about.getByText(item.value, { exact: true })).toBeVisible();
    await expect(about.getByText(item.label, { exact: true })).toBeVisible();
  }
});

test("the questions panel asks every question", async ({ page }) => {
  const panel = page.locator("#questions");
  await expect(
    panel.getByRole("heading", { name: landing.questions.headingLead })
  ).toBeVisible();
  for (const question of landing.questions.items) {
    await expect(panel.getByText(question, { exact: true })).toBeVisible();
  }
});

test("selected work stacks only visible featured projects", async ({
  page,
}) => {
  const work = page.locator("#work");
  const expected = visibleProjects
    .filter((p) => p.featured)
    .map((p) => p.title);

  await expect(work.getByRole("article")).toHaveCount(expected.length);
  for (const title of expected) {
    await expect(
      work.getByRole("heading", { level: 3, name: title })
    ).toBeAttached();
  }
  await expect(work.getByText(hiddenProject.title)).toHaveCount(0);
});

test("a work card opens its case study", async ({ page }) => {
  await page
    .getByRole("link", { name: "Read the case study: Orbit Analytics" })
    .click();
  await expect(page).toHaveURL(/\/projects\/orbit-analytics$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Orbit Analytics" })
  ).toBeVisible();
});

test("the loop section shows all four stages", async ({ page }) => {
  const loop = page.locator("#how-i-work");
  await expect(
    loop.getByRole("heading", { level: 2, name: landing.loop.heading }).first()
  ).toBeAttached();
  for (const [i, stage] of landing.loop.stages.entries()) {
    const label = `${String(i + 1).padStart(2, "0")} ${stage.title}`;
    await expect(
      loop.getByRole("heading", { level: 3, name: label }).first()
    ).toBeAttached();
  }
});

test("off-the-clock folders show every hobby", async ({ page }) => {
  const section = page.locator("#off-the-clock");
  await expect(
    section.getByRole("heading", { name: landing.offTheClock.heading })
  ).toBeVisible();
  for (const hobby of landing.offTheClock.hobbies) {
    await expect(section.getByText(hobby.description)).toBeVisible();
  }
});

test("writing lists the four newest visible articles", async ({ page }) => {
  const blogs = page.locator("#latest-blogs");
  const newest = [...visibleBlogs]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);

  const rows = blogs.getByRole("link", { name: /^Read article:/ });
  await expect(rows).toHaveCount(newest.length);
  for (const [i, blog] of newest.entries()) {
    await expect(rows.nth(i)).toHaveAccessibleName(
      `Read article: ${blog.title} on ${blog.platform}`
    );
    await expect(rows.nth(i)).toHaveAttribute("href", blog.url);
    await expect(rows.nth(i)).toHaveAttribute("target", "_blank");
  }
});

test("'browse all' links lead to the full listings", async ({ page }) => {
  await page.locator("#view-all-projects").click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.goto("/");
  await page.locator("#view-all-blogs").click();
  await expect(page).toHaveURL(/\/blogs$/);
});

test("contact section has the form", async ({ page }) => {
  const contact = page.locator("#contact");
  await expect(
    contact.getByRole("heading", { name: landing.contact.heading })
  ).toBeVisible();
  await expect(contact.getByLabel("Name")).toBeVisible();
  await expect(contact.getByLabel("Email")).toBeVisible();
  await expect(contact.getByLabel("Message")).toBeVisible();
  await expect(
    contact.getByRole("button", { name: "Send Message" })
  ).toBeVisible();
});

test.describe("intro loader", () => {
  test.use({ playIntro: true });

  test("plays once per session without a percentage, then lifts", async ({
    page,
  }) => {
    // beforeEach already loaded the page with the intro enabled.
    const loader = page.getByTestId("intro-loader");
    await expect(loader).toBeHidden({ timeout: 5_000 });
    await expect(loader).not.toContainText(/\d/);
    await expect(page.locator("html")).not.toHaveAttribute("data-intro");

    await page.reload();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro");
    await expect(loader).toBeHidden();
  });
});
