/**
 * /uses and the 404 page.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";

test.describe("/uses", () => {
  test("lists every tool category with its items", async ({ page }) => {
    await page.goto("/uses");

    await expect(page).toHaveTitle(/^Uses \|/);
    await expect(
      page.getByRole("heading", { level: 1, name: "What I Use" })
    ).toBeVisible();
    const categories = page.getByRole("heading", { level: 2 });
    await expect(categories).toContainText([
      "Development",
      "AI Tools",
      "Design",
      "Gaming",
      "Fitness",
    ]);

    for (const tool of [
      "React Native & Expo",
      "TypeScript & JavaScript",
      "Claude Code",
      "Cursor",
    ]) {
      await expect(
        page.getByRole("heading", { level: 3, name: tool })
      ).toBeVisible();
    }
    await expect(
      page.getByRole("img", { name: "Development icon" })
    ).toBeVisible();
  });
});

test.describe("404", () => {
  for (const path of [
    "/this-page-does-not-exist",
    "/projects/x/y/z",
    "/blogs/a/b",
  ]) {
    test(`${path} returns the custom 404 page`, async ({ page }) => {
      const res = await page.goto(path);

      expect(res?.status()).toBe(404);
      await expect(page.getByText("404", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toContainText(
        "This page fell off the line"
      );
    });
  }

  test("the 404 page links back home", async ({ page }) => {
    await page.goto("/nowhere");
    await page.getByRole("link", { name: "Return to the home page" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#hero")).toBeVisible();
  });

  test("the site chrome (navbar and footer) is still there", async ({
    page,
  }) => {
    await page.goto("/nowhere");
    await expect(page.locator("#nav-logo")).toBeVisible();
    await expect(page.locator("footer")).toBeAttached();
  });
});
