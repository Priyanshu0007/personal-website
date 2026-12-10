/**
 * Light/dark theme: toggling, persistence across navigation and reloads,
 * and no flash of the wrong theme on load.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import type { Page } from "@playwright/test";

const html = (page: Page) => page.locator("html");
const toggle = (page: Page) =>
  page.locator("header").getByRole("button", { name: "Toggle Theme" });

test("starts in light mode by default", async ({ page }) => {
  await page.goto("/");
  await expect(html(page)).toHaveClass(/\blight\b/);
  await expect(html(page)).not.toHaveClass(/\bdark\b/);
});

test("toggles between light and dark and stores the choice", async ({
  page,
}) => {
  await page.goto("/");
  await expect(toggle(page)).toBeEnabled();

  await toggle(page).click();
  await expect(html(page)).toHaveClass(/\bdark\b/);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");
  await expect(toggle(page).locator("svg.lucide-sun")).toBeVisible();

  await toggle(page).click();
  await expect(html(page)).toHaveClass(/\blight\b/);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(
    "light"
  );
  await expect(toggle(page).locator("svg.lucide-moon")).toBeVisible();
});

test("the dark theme changes the page colours", async ({ page }) => {
  await page.goto("/");
  const background = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await background();

  await toggle(page).click();
  await expect(html(page)).toHaveClass(/\bdark\b/);

  await expect.poll(background).not.toBe(light);
});

test("the choice persists across navigation and reloads", async ({ page }) => {
  await page.goto("/");
  await toggle(page).click();
  await expect(html(page)).toHaveClass(/\bdark\b/);

  await page.locator("#nav-projects-desktop").click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(html(page)).toHaveClass(/\bdark\b/);

  await page.reload();
  await expect(html(page)).toHaveClass(/\bdark\b/);
});

test("a saved dark theme is applied before the page paints", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto("/uses", { waitUntil: "commit" });

  // next-themes applies the class from an inline script in <head>.
  await page.waitForSelector("html.dark", { state: "attached" });
  expect(
    await page.evaluate(() => document.documentElement.style.colorScheme)
  ).toBe("dark");
});
