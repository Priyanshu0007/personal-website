/**
 * Landing page: every section renders from landing.json and the database,
 * and its calls to action lead to the right places.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import landing from "@/data/landing.json";
import personal from "@/data/personal.json";
import {
  hiddenProject,
  SEED_GITHUB,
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
  for (const line of landing.hero.headline) {
    await expect(h1).toContainText(line);
  }
});

test("hero shows the eyebrow and summary over the world", async ({ page }) => {
  const hero = page.locator("#hero");
  await expect(hero.getByText(landing.hero.eyebrow)).toBeVisible();
  await expect(hero.getByText(landing.hero.summary)).toBeVisible();
});

test("the hero world is a decorative picture", async ({ page }) => {
  const view = page.locator("#hero .world-view");
  await expect(view).toBeVisible();
  await expect(view).toHaveAttribute("aria-hidden", "true");
  // Without WebGPU (headless CI) the server-rendered SVG stays the picture.
  await expect(view.locator("svg.world-still").first()).toBeAttached();
});

test("scrolling the hero walks through the four loop stages", async ({
  page,
}) => {
  const steps = page.getByRole("navigation", { name: landing.loop.eyebrow });
  // Hidden over the headline; it appears once the camera starts flying.
  await expect(steps).toBeHidden();

  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 1600);
  await expect(steps).toBeVisible();
  for (const [i, stage] of landing.loop.stages.entries()) {
    await expect(
      steps.getByRole("button", {
        name: `${String(i + 1).padStart(2, "0")} ${stage.title}`,
      })
    ).toBeVisible();
  }
  await expect(steps.locator("[aria-current='step']")).toHaveCount(1);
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

test("about section shows the statement", async ({ page }) => {
  const about = page.locator("#about");
  await expect(about.getByText(landing.statement.eyebrow)).toBeVisible();
  // Screen readers get the sentence once; the word-by-word copy is hidden.
  await expect(about.locator(".sr-only")).toHaveText(landing.statement.text);
});

test("open source reads its numbers from the API route", async ({ page }) => {
  const section = page.locator("#open-source");
  await section.scrollIntoViewIfNeeded();
  await expect(
    section.getByRole("heading", { name: landing.openSource.heading })
  ).toBeVisible();

  const [newest] = [...SEED_GITHUB.merged].sort((a, b) =>
    b.closedAt.localeCompare(a.closedAt)
  );
  await expect(
    section.getByRole("link", { name: new RegExp(newest?.title ?? "") })
  ).toHaveAttribute(
    "href",
    `https://github.com/${newest?.repo}/pull/${newest?.number}`
  );
  await expect(
    section.getByText(String(SEED_GITHUB.merged.length), { exact: true })
  ).toBeVisible();
  await expect(
    section.getByText(String(SEED_GITHUB.openedPrs), { exact: true })
  ).toBeVisible();

  // The merge graph labels each repository's trunk with a link.
  const graph = section.getByRole("figure", { name: "Merged into" });
  for (const repo of new Set(SEED_GITHUB.merged.map((pr) => pr.repo))) {
    await expect(
      graph.getByRole("link", {
        name: new RegExp(`^${repo}\\s*\\d+\\s*merged$`),
      })
    ).toHaveAttribute("href", `https://github.com/${repo}`);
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

test("off-the-clock cards show every hobby", async ({ page }) => {
  const section = page.locator("#off-the-clock");
  await expect(
    section.getByRole("heading", { name: landing.offTheClock.heading })
  ).toBeVisible();
  for (const hobby of landing.offTheClock.hobbies) {
    await expect(
      section.getByRole("heading", { level: 3, name: hobby.title })
    ).toBeVisible();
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

  test("lets go as soon as the visitor scrolls", async ({ page, context }) => {
    // A new tab is a new session, so the intro plays again. The page's code
    // never arrives: only the inline boot script is there to answer.
    await page.close();
    const fresh = await context.newPage();
    await fresh.route("**/_next/static/chunks/**/*.js", () => {});
    await fresh.goto("/", { waitUntil: "commit" });
    const html = fresh.locator("html");
    await expect(html).toHaveAttribute("data-intro", /play|out/);
    await fresh.mouse.move(200, 300);
    await fresh.mouse.wheel(0, 200);
    await expect(html).toHaveAttribute("data-intro", "out");
    await fresh.mouse.wheel(0, 200);
    await expect
      .poll(() => fresh.evaluate(() => window.scrollY))
      .toBeGreaterThan(0);
  });
});
