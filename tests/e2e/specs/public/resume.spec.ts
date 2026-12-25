/**
 * /resume: the picture of the resume, the PDF viewer behind it (real pdfium
 * WASM engine), download and copy-link actions, and the contact form.
 */
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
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

const picture = (page: Page) =>
  page.getByRole("img", { name: /^First page of .* resume$/ });

/** Swaps the picture for the PDF viewer. */
async function openViewer(page: Page) {
  await page.getByRole("button", { name: /PDF viewer/ }).click();
  await expect(picture(page)).toHaveCount(0);
}

test("shows the resume before downloading the PDF engine", async ({ page }) => {
  const engine: string[] = [];
  page.on("request", (request) => {
    if (/\.wasm$|resume\.pdf$/.test(request.url())) engine.push(request.url());
  });
  await page.reload();

  await expect(picture(page)).toBeVisible();
  // Rejects unless the picture arrived and could be decoded.
  await picture(page).evaluate((img: HTMLImageElement) => img.decode());
  expect(engine).toEqual([]);

  await openViewer(page);
  await expect.poll(() => engine.length).toBeGreaterThan(0);
});

test("the build drew the picture from the PDF", async ({ page, request }) => {
  // The browser gets a stub for optimized images, so ask for the original.
  const src = await picture(page).getAttribute("src");
  const original = new URL(src!, "http://localhost").searchParams.get("url")!;
  expect(original).toMatch(/^\/resume\/preview\/[0-9a-f]+$/);

  const res = await request.get(original);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  const png = await res.body();
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  // Twice the sheet's 860px, and in the fixture's US Letter shape.
  expect(png.readUInt32BE(16)).toBe(1720);
  expect(png.readUInt32BE(20)).toBe(Math.round((1720 * 792) / 612));
});

test("the PDF engine loads and renders the resume", async ({ page }) => {
  const viewer = page.locator("#resume .resume-sheet");
  await openViewer(page);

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

test("falls back to the PDF viewer when the picture is missing", async ({
  page,
}) => {
  await page.route(/\/_next\/image\?/, (route) =>
    route.fulfill({ status: 404 })
  );
  await page.reload();

  await expect(picture(page)).toHaveCount(0);
  await expect(page.locator("#resume .resume-sheet img").first()).toBeVisible({
    timeout: 30_000,
  });
});

test("the wheel over the resume scrolls the page", async ({ page }) => {
  const viewer = page.locator("#resume .resume-sheet");
  await openViewer(page);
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
