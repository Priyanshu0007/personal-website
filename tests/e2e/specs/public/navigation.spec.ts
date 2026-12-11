/**
 * Desktop navigation: navbar, footer, history, skip link and the navbar's
 * scroll behaviour.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import personal from "@/data/personal.json";

const header = (page: import("@playwright/test").Page) =>
  page.locator("header").first();

// Home is the block mark and Resume is the call to action; the rest are
// inline links.
const inline = personal.navigation.filter(
  (item) => item.href !== "/" && item.label !== "Resume"
);

test("every inline navbar link opens its page and is marked as current", async ({
  page,
}) => {
  await page.goto("/");

  for (const item of inline) {
    const link = page.locator(`#nav-${item.label.toLowerCase()}-desktop`);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${item.href}$`));
    await expect(link).toHaveAttribute("aria-current", "page");
    // Exactly one item is current.
    await expect(header(page).locator('[aria-current="page"]')).toHaveCount(1);
  }
});

test("the Resume call to action opens the resume", async ({ page }) => {
  await page.goto("/");
  await page.locator("#nav-resume-desktop").click();
  await expect(page).toHaveURL(/\/resume$/);
});

test("the logo returns to the home page", async ({ page }) => {
  await page.goto("/uses");
  await page.locator("#nav-logo").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#hero")).toBeVisible();
});

test("client-side navigation works with browser back and forward", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#nav-projects-desktop").click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.locator("#nav-blogs-desktop").click();
  await expect(page).toHaveURL(/\/blogs$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "All Projects" })
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/projects$/);
});

test("social links open in a new tab safely", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  for (const [label, href] of [
    ["Visit GitHub Profile", personal.socials.github],
    ["Visit LinkedIn Profile", personal.socials.linkedin],
  ] as const) {
    const link = footer.getByRole("link", { name: label });
    await expect(link).toHaveAttribute("href", href);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(link).toHaveAttribute("rel", /noreferrer/);
  }
});

test("footer has quick links, every social profile and the copyright", async ({
  page,
}) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await footer.scrollIntoViewIfNeeded();

  await expect(
    footer.getByText(`© ${new Date().getFullYear()} ${personal.name}`)
  ).toBeVisible();
  for (const [id, href] of [
    ["footer-github", personal.socials.github],
    ["footer-linkedin", personal.socials.linkedin],
    ["footer-medium", personal.socials.medium],
    ["footer-devto", personal.socials.devto],
  ] as const) {
    await expect(footer.locator(`#${id}`)).toHaveAttribute("href", href);
    await expect(footer.locator(`#${id}`)).toHaveAttribute("target", "_blank");
  }

  await footer.locator('a[href="/uses"]').first().click();
  await expect(page).toHaveURL(/\/uses$/);
});

test("the skip link is the first focusable element and jumps to the content", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");

  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
});

test("the navbar tucks into a narrower pill after scrolling and widens at the top", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toHaveClass(/max-w-full/);

  await page.mouse.wheel(0, 1200);
  await expect(nav).toHaveClass(/max-w-\[820px\]/);

  // Scroll back the way a visitor would: Lenis eases wheel scrolling, so a
  // programmatic scrollTo mid-ease would be overridden by the running ease.
  await page.mouse.wheel(0, -5000);
  await expect(nav).toHaveClass(/max-w-full/);
});

test("scrolling while the page is still hydrating is not undone", async ({
  page,
}) => {
  // Hold back the JS so the page is readable but not yet hydrated, like on a
  // slow phone (or a slow CI runner).
  await page.route("**/_next/static/chunks/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fallback();
  });
  await page.goto("/projects", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: "instant" }));

  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(400);
});

test("filters keep the scroll position (no jump to top)", async ({ page }) => {
  await page.goto("/projects");
  await page.evaluate(() => window.scrollTo({ top: 200, behavior: "instant" }));
  // The precondition: the page is really scrolled before filtering.
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(100);
  await page.locator("#filter-react-js").click();
  await expect(page).toHaveURL(/category=react-js/);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
});
