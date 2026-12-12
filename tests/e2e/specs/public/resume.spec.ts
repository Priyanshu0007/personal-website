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
  const viewer = page.locator("#resume .resume-sheet");

  // Loading states go away…
  await expect(viewer.getByText("Starting the PDF engine…")).toBeHidden({
    timeout: 30_000,
  });
  await expect(viewer.getByText("Loading the viewer…")).toBeHidden();
  // …and the first page is drawn as an image.
  const pageImage = viewer.locator("img").first();
  await expect(pageImage).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => pageImage.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test("the wheel over the resume scrolls the page", async ({ page }) => {
  const viewer = page.locator("#resume .resume-sheet");
  await expect(viewer.locator("img").first()).toBeVisible({ timeout: 30_000 });
  await viewer.scrollIntoViewIfNeeded();

  // Nothing on the sheet may trap the wheel (`data-lenis-prevent` gives it
  // `overscroll-behavior: contain`, and the page stopped under the pointer).
  await expect(viewer.locator("[data-lenis-prevent]")).toHaveCount(0);

  const box = await viewer.boundingBox();
  if (!box) throw new Error("the resume sheet has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const before = await page.evaluate(() => window.scrollY);
  // Enough to run through the viewer's own scroll, then the page's.
  for (let i = 0; i < 8; i += 1) await page.mouse.wheel(0, 400);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(before + 200);
});

test("Download Resume saves the PDF file", async ({ page }) => {
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: /Download resume/ })
    .or(page.getByRole("link", { name: /Download resume/ }))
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

  await page.getByRole("button", { name: /Copy link/ }).click();

  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    RESUME_URL
  );
  // The confirmation resets after two seconds.
  await expect(page.getByText("Copy link")).toBeVisible({ timeout: 5_000 });
});

test("offers the contact form below the resume", async ({ page }) => {
  await expect(
    page.getByRole("heading", { name: "Get in Touch" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send Message" })
  ).toBeVisible();
});
