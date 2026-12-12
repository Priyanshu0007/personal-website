/**
 * Analytics in the real browser: the Clarity tag loads with the configured
 * project id once the visitor interacts, and user actions are recorded as Clarity events
 * with their tags. The Clarity script is stubbed, so the snippet's queue
 * (`window.clarity.q`) holds every call.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import { CLARITY_PROJECT_ID } from "@/tests/e2e/support/constants";

test("loads the Clarity tag on the first interaction", async ({ page }) => {
  const url = `https://www.clarity.ms/tag/${CLARITY_PROJECT_ID}`;
  let requested = false;
  page.on("request", (request) => {
    if (request.url() === url) requested = true;
  });
  await page.goto("/");
  // Events can be queued straight away…
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");
  // …but the tag (and its third-party cookies) waits for the visitor.
  expect(requested).toBe(false);

  const tag = page.waitForRequest(url);
  await page.mouse.move(40, 40);
  await tag;
});

test("navbar clicks are tracked with the link and destination", async ({
  page,
  clarity,
}) => {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");

  await page.locator("#nav-uses-desktop").click();
  await expect(page).toHaveURL(/\/uses$/);

  await expect.poll(() => clarity.events()).toContain("nav_link_click");
  expect(await clarity.tags()).toMatchObject({
    link_name: "Uses",
    destination: "/uses",
  });
});

test("opening a project is tracked with its slug and name", async ({
  page,
  clarity,
}) => {
  await page.goto("/projects");
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");

  await page.getByRole("link", { name: "View project: Atlas Maps" }).click();
  await expect(page).toHaveURL(/\/projects\/atlas-maps$/);

  await expect.poll(() => clarity.events()).toContain("project_view");
  expect(await clarity.tags()).toMatchObject({
    project_slug: "atlas-maps",
    project_name: "Atlas Maps",
  });
});

test("footer quick links are tracked", async ({ page, clarity }) => {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");

  await page.locator("footer").locator('a[href="/projects"]').click();
  await expect(page).toHaveURL(/\/projects$/);

  await expect.poll(() => clarity.events()).toContain("footer_link_click");
});

test("toggling the theme is tracked with the new theme", async ({
  page,
  clarity,
}) => {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");

  await page
    .locator("header")
    .getByRole("button", { name: "Toggle Theme" })
    .click();

  await expect.poll(() => clarity.events()).toContain("theme_toggle");
  expect(await clarity.tags()).toMatchObject({ new_theme: "dark" });
});

test("footer social links are tracked with platform and location", async ({
  page,
  clarity,
}) => {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");

  await page.locator("#footer-medium").click({ modifiers: ["ControlOrMeta"] });

  await expect.poll(() => clarity.events()).toContain("social_link_click");
  expect(await clarity.tags()).toMatchObject({
    platform: "medium",
    location: "footer",
  });
});

test("a successful contact submission is tracked", async ({
  page,
  clarity,
}) => {
  await page.goto("/#contact");
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");

  const form = page.locator("#contact form");
  await form.getByLabel("Name").fill("Tracker");
  await form.getByLabel("Email").fill("tracker@example.com");
  await form.getByLabel("Message").fill("Testing analytics on submit.");
  await form.getByRole("button", { name: "Send Message" }).click();
  await expect(form.getByRole("alert")).toContainText("Success!");

  await expect.poll(() => clarity.events()).toContain("contact_form_submit");
});

test("a failed contact submission is tracked with the error", async ({
  page,
  clarity,
}) => {
  await page.goto("/#contact");
  await expect
    .poll(() => page.evaluate(() => typeof window.clarity))
    .toBe("function");

  const form = page.locator("#contact form");
  await form.getByLabel("Name").fill("Tracker");
  await form.getByLabel("Email").fill("tracker@example.com");
  await form.getByLabel("Message").fill("Too short");
  await form.getByRole("button", { name: "Send Message" }).click();
  await expect(form.getByRole("alert")).toContainText("Error!");

  await expect.poll(() => clarity.events()).toContain("contact_form_error");
  expect(await clarity.tags()).toMatchObject({
    error_message: "Message must be at least 10 characters.",
  });
});
