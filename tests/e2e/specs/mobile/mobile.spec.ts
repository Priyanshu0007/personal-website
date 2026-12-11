/**
 * Phone layout (Pixel 7): bottom tab bar navigation, its shrink-on-scroll
 * behaviour, and touch interactions on key pages.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import type { Page } from "@playwright/test";
import personal from "@/data/personal.json";

const tabBar = (page: Page) => page.getByRole("navigation", { name: "Tabs" });

test("shows the floating top bar and the bottom tab bar", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("#nav-logo")).toBeVisible();
  await expect(page.locator("#nav-projects-desktop")).toBeHidden();
  await expect(tabBar(page)).toBeVisible();
  for (const item of personal.navigation) {
    await expect(
      page.locator(`#nav-${item.label.toLowerCase()}-mobile`)
    ).toBeVisible();
  }
});

test("bottom tabs navigate and slide the pill to the current page", async ({
  page,
}) => {
  await page.goto("/");

  for (const item of personal.navigation.filter((i) => i.href !== "/")) {
    const tab = page.locator(`#nav-${item.label.toLowerCase()}-mobile`);
    await tab.tap();
    await expect(page).toHaveURL(new RegExp(`${item.href}$`));
    await expect(tab).toHaveAttribute("aria-current", "page");
    // Exactly one pill, and it sits inside the current tab.
    await expect(tabBar(page).locator(".bg-text")).toHaveCount(1);
    await expect(tab.locator(".bg-text")).toHaveCount(1);
  }
  await page.locator("#nav-home-mobile").tap();
  await expect(page).toHaveURL(/\/$/);
});

test("tab labels fold away scrolling down and return scrolling up", async ({
  page,
}) => {
  await page.goto("/");
  const bar = tabBar(page);
  const label = page.locator("#nav-projects-mobile .tab-label");
  const height = () => bar.evaluate((el) => el.getBoundingClientRect().height);
  const width = () => bar.evaluate((el) => el.getBoundingClientRect().width);
  await expect(bar).not.toHaveAttribute("data-compact");
  const open = await height();
  const wide = await width();

  await page.evaluate(() => window.scrollTo(0, 1500));
  await expect(bar).toHaveAttribute("data-compact", "");
  await expect.poll(height).toBeLessThan(open - 5);
  // The bar narrows too, like the desktop pill.
  await expect.poll(width).toBeLessThan(wide - 40);
  await expect(label).toHaveCSS("opacity", "0");

  await page.evaluate(() => window.scrollBy(0, -400));
  await expect(bar).not.toHaveAttribute("data-compact");
  await expect.poll(height).toBeGreaterThan(open - 1);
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
