/**
 * /resume: the PDF viewer (real pdfium WASM engine), download and copy-link
 * actions, and the contact form.
 */
import { readFile } from "node:fs/promises";
import { test, expect } from "@/tests/e2e/fixtures/test";
import { RESUME_PDF } from "@/tests/e2e/support/assets";
import { RESUME_URL } from "@/tests/e2e/support/constants";

test.beforeEach(async ({ page }) => {
  await page.goto("/resume");
});

test("has a title and heading", async ({ page }) => {
  await expect(page).toHaveTitle(/^Resume \|/);
  await expect(
    page.getByRole("heading", { level: 1, name: "My Resume" })
  ).toBeVisible();
});

test("the PDF engine loads and renders the resume", async ({ page }) => {
  const viewer = page.locator("#resume .glass-card").first();

  // Loading states go away…
  await expect(viewer.getByText("Initializing PDF Engine...")).toBeHidden({
    timeout: 30_000,
  });
  await expect(
    viewer.getByText("Loading PDF Engine & Plugins...")
  ).toBeHidden();
  // …and the first page is drawn as an image.
  const pageImage = viewer.locator("img").first();
  await expect(pageImage).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => pageImage.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test("Download Resume saves the PDF file", async ({ page }) => {
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: /Download Resume/ })
    .or(page.getByRole("link", { name: /Download Resume/ }))
    .first()
    .click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe("Priyanshu_Gupta_Resume.pdf");
  const file = await readFile((await download.path())!);
  expect(file.subarray(0, 5).toString()).toBe("%PDF-");
  expect(file.equals(RESUME_PDF)).toBe(true);
});

test("Copy Link copies the resume URL and confirms it", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "clipboard permissions are Chromium-only"
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);

  await page.getByRole("button", { name: /Copy Link/ }).click();

  await expect(page.getByText("Copied!")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    RESUME_URL
  );
  // The confirmation resets after two seconds.
  await expect(page.getByText("Copy Link")).toBeVisible({ timeout: 5_000 });
});

test("offers the contact form below the resume", async ({ page }) => {
  await expect(
    page.getByRole("heading", { name: "Get in Touch" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send Message" })
  ).toBeVisible();
});
