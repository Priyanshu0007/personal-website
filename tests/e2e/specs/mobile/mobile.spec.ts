/**
 * Phone layout (Pixel 7): bottom tab bar navigation, its shrink-on-scroll
 * behaviour, and touch interactions on key pages.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import type { Page } from "@playwright/test";
import personal from "@/data/personal.json";

const tabBar = (page: Page) =>
  page.locator("nav").filter({ has: page.locator("#nav-home-mobile") });

test("shows the mobile chrome instead of the desktop navbar", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.locator("#nav-logo-desktop")).toBeHidden();
  await expect(page.locator("#nav-logo-mobile")).toBeVisible();
  await expect(tabBar(page)).toBeVisible();
  for (const item of personal.navigation) {
    await expect(
      page.locator(`#nav-${item.label.toLowerCase()}-mobile`)
    ).toBeVisible();
  }
});

// The active tab is drawn with a highlight pill. (Unlike the desktop links,
// the mobile tabs do not set aria-current.)
const activePill = (page: Page) =>
  tabBar(page).locator('[class*="bg-primary/10"]');

test("bottom tabs navigate and highlight the current page", async ({
  page,
}) => {
  await page.goto("/");

  for (const item of personal.navigation.filter((i) => i.href !== "/")) {
    const tab = page.locator(`#nav-${item.label.toLowerCase()}-mobile`);
    await tab.tap();
    await expect(page).toHaveURL(new RegExp(`${item.href}$`));
    await expect(activePill(page)).toHaveCount(1);
    await expect(tab.locator('[class*="bg-primary/10"]')).toHaveCount(1);
  }
  await page.locator("#nav-home-mobile").tap();
  await expect(page).toHaveURL(/\/$/);
});

test("the tab bar collapses while scrolling down and expands scrolling up", async ({
  page,
}) => {
  await page.goto("/");
  const bar = tabBar(page);
  const width = () => bar.evaluate((el) => el.getBoundingClientRect().width);
  // Wait for the entrance animation to settle at full width.
  await expect.poll(width).toBeGreaterThan(300);

  await page.evaluate(() => window.scrollTo(0, 1500));
  await expect.poll(width).toBeLessThan(250);
  // Labels are hidden when collapsed.
  await expect(
    page.locator("#nav-projects-mobile").getByText("Projects")
  ).toBeHidden();

  await page.evaluate(() => window.scrollBy(0, -400));
  await expect.poll(width).toBeGreaterThan(300);
});

test("the page has no horizontal overflow on a phone", async ({ page }) => {
  for (const path of [
    "/",
    "/projects",
    "/projects/orbit-analytics",
    "/blogs",
    "/uses",
    "/resume",
  ]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("project filters work by tapping", async ({ page }) => {
  await page.goto("/projects");
  await page.locator("#filter-react-native").tap();

  await expect(page).toHaveURL(/category=react-native/);
  await expect(page.getByRole("link", { name: /^View project:/ })).toHaveCount(
    1
  );
});

test("the gallery lightbox opens and closes on a phone", async ({ page }) => {
  await page.goto("/projects/orbit-analytics");
  await page.getByAltText("Orbit Analytics screenshot 1").tap({ force: true });
  await expect(
    page.getByRole("button", { name: "Close lightbox" })
  ).toBeVisible();

  await page.getByRole("button", { name: "Next screenshot" }).tap();
  await expect(page.getByText(/^02 \//)).toBeVisible();
  await page.getByRole("button", { name: "Close lightbox" }).tap();
  await expect(
    page.getByRole("button", { name: "Close lightbox" })
  ).toBeHidden();
});

test("the theme can be switched from the mobile header", async ({ page }) => {
  await page.goto("/");
  const toggle = page
    .getByRole("button", { name: "Toggle Theme" })
    .filter({ visible: true });
  await toggle.tap();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("the contact form can be submitted on a phone", async ({
  page,
  services,
}) => {
  await page.goto("/#contact");
  const form = page.locator("#contact form");
  const from = `mobile-${Date.now()}@example.com`;
  await form.getByLabel("Name").fill("Mobile Visitor");
  await form.getByLabel("Email").fill(from);
  await form.getByLabel("Message").fill("Sent from a phone during E2E.");
  await form.getByRole("button", { name: "Send Message" }).tap();

  await expect(form.getByRole("alert")).toContainText("Success!");
  await services.waitForEmail({ replyTo: from });
});
