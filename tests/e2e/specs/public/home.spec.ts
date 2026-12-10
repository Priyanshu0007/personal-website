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

test("has the site title and a single h1 with the owner's name", async ({
  page,
}) => {
  await expect(page).toHaveTitle(personal.seo.title);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveCount(1);
  await expect(h1).toContainText(landing.hero.name);
});

test("hero shows the tagline, description, roles and profile picture", async ({
  page,
}) => {
  const hero = page.locator("#hero");
  await expect(hero.getByText(landing.hero.tagline)).toBeVisible();
  await expect(hero.getByText(landing.hero.description)).toBeVisible();
  for (const role of landing.hero.roles) {
    await expect(hero.getByText(role, { exact: true }).first()).toBeAttached();
  }
  const avatar = hero.getByAltText(`Profile picture of ${landing.hero.name}`);
  await expect(avatar).toBeVisible();
  await expect(avatar).toHaveJSProperty("complete", true);
});

test("primary call to action opens the projects page", async ({ page }) => {
  await page.locator("#hero-cta-primary").click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "All Projects" })
  ).toBeVisible();
});

test("secondary call to action scrolls to the contact section", async ({
  page,
}) => {
  await page.locator("#hero-cta-secondary").click();
  await expect(page).toHaveURL(/#contact$/);
  await expect(page.locator("#contact")).toBeInViewport();
});

test("about section shows the bio, experience stats and skills", async ({
  page,
}) => {
  const about = page.locator("#about");
  await expect(
    about.getByRole("heading", { name: landing.about.heading })
  ).toBeVisible();
  await expect(about.getByText(landing.about.bio)).toBeVisible();
  for (const stat of Object.values(landing.about.experience)) {
    await expect(about.getByText(stat, { exact: true })).toBeVisible();
  }
  for (const skill of landing.about.skills) {
    await expect(about.getByText(skill, { exact: true }).first()).toBeVisible();
  }
});

test("featured section lists only visible featured projects", async ({
  page,
}) => {
  const featured = page.locator("#featured-projects");
  const expected = visibleProjects
    .filter((p) => p.featured)
    .map((p) => p.title);

  await expect(
    featured.getByRole("link", { name: /^View project:/ })
  ).toHaveCount(expected.length);
  for (const title of expected) {
    await expect(
      featured.getByRole("link", { name: `View project: ${title}` })
    ).toBeVisible();
  }
  await expect(featured.getByText(hiddenProject.title)).toHaveCount(0);
});

test("a featured project card opens its detail page", async ({ page }) => {
  await page
    .getByRole("link", { name: "View project: Orbit Analytics" })
    .click();
  await expect(page).toHaveURL(/\/projects\/orbit-analytics$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Orbit Analytics" })
  ).toBeVisible();
});

test("latest blogs shows the three newest visible articles", async ({
  page,
}) => {
  const blogs = page.locator("#latest-blogs");
  const newest = [...visibleBlogs]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  const cards = blogs.getByRole("link", { name: /^Read article:/ });
  await expect(cards).toHaveCount(3);
  for (const [i, blog] of newest.entries()) {
    await expect(cards.nth(i)).toHaveAccessibleName(
      `Read article: ${blog.title} on ${blog.platform}`
    );
    await expect(cards.nth(i)).toHaveAttribute("href", blog.url);
    await expect(cards.nth(i)).toHaveAttribute("target", "_blank");
  }
});

test("'view all' links lead to the full listings", async ({ page }) => {
  await page.locator("#view-all-projects").click();
  await expect(page).toHaveURL(/\/projects$/);

  await page.goto("/");
  await page.locator("#view-all-blogs").click();
  await expect(page).toHaveURL(/\/blogs$/);
});

test("tech marquee lists the whole stack", async ({ page }) => {
  for (const tech of landing.techStack) {
    await expect(page.getByText(tech, { exact: true }).first()).toBeAttached();
  }
});

test("beyond-code section shows every hobby", async ({ page }) => {
  const section = page.locator("#beyond-code");
  await expect(
    section.getByRole("heading", { name: landing.beyondCode.heading })
  ).toBeVisible();
  for (const hobby of landing.beyondCode.hobbies) {
    await expect(
      section.getByRole("heading", { level: 3, name: hobby.title })
    ).toBeVisible();
    await expect(
      section.getByRole("img", { name: `${hobby.title} icon` })
    ).toBeVisible();
  }
});

test("contact section has the form and social links", async ({ page }) => {
  const contact = page.locator("#contact");
  await expect(
    contact.getByRole("heading", { name: landing.contact.heading })
  ).toBeVisible();
  await expect(contact.getByLabel("Name")).toBeVisible();
  await expect(contact.getByLabel("Email")).toBeVisible();
  await expect(contact.getByLabel("Message")).toBeVisible();
  await expect(
    contact.locator(`a[href="${personal.socials.linkedin}"]`)
  ).toBeVisible();
  await expect(
    contact.locator(`a[href="${personal.socials.github}"]`)
  ).toBeVisible();
});
