/**
 * Phone layout (Pixel 7): bottom tab bar navigation, its shrink-on-scroll
 * behaviour, and touch interactions on key pages.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import type { Page } from "@playwright/test";
import landing from "@/data/landing.json";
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

/**
 * Stops the hero's entrance, which slides the copy up into place. Positions
 * read while it runs differ from one moment to the next, more so on a slow
 * CI runner.
 */
async function settleHero(page: Page) {
  await page.addStyleTag({
    content: "[data-enter] > * { animation: none !important; }",
  });
}

/** Visible page sizes, with the browser's own bars showing where it has any. */
const HERO_SIZES = [
  { name: "smallest phone", width: 320, height: 568 },
  { name: "small Android", width: 360, height: 560 },
  { name: "Android", width: 360, height: 640 },
  { name: "iPhone SE", width: 375, height: 553 },
  { name: "iPhone in Safari", width: 390, height: 664 },
  { name: "iPhone, full height", width: 390, height: 844 },
  { name: "Pixel", width: 412, height: 732 },
  { name: "large iPhone", width: 430, height: 740 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "low laptop window", width: 1280, height: 640 },
];

for (const { name, width, height } of HERO_SIZES) {
  test(`hero copy, hint and bars never overlap: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settleHero(page);

    // Top to bottom, each block ends before the next one starts.
    const blocks = [
      "header nav",
      "#hero .eyebrow",
      "#hero-title",
      ".world-summary",
      ".world-cta",
      ".world-scroll-hint",
      ".tabbar-nav",
    ];
    const boxes: Array<{ selector: string; top: number; bottom: number }> = [];
    for (const selector of blocks) {
      const block = page.locator(selector);
      // The hint gives way on short screens; the tab bar is for phones.
      if (!(await block.isVisible())) continue;
      const box = await block.boundingBox();
      if (box) boxes.push({ selector, top: box.y, bottom: box.y + box.height });
    }
    expect(boxes.length).toBeGreaterThanOrEqual(5);
    boxes.slice(1).forEach((box, i) => {
      const above = boxes[i]!;
      expect(
        box.top,
        `${box.selector} starts below ${above.selector}`
      ).toBeGreaterThanOrEqual(above.bottom);
    });
    expect(boxes.at(-1)!.bottom).toBeLessThanOrEqual(height);
  });
}

test("the tab bar fits the narrowest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const box = await tabBar(page).boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(8);
  expect(box!.x + box!.width).toBeLessThanOrEqual(312);
});

test("the hero buttons share one row on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/");
  await settleHero(page);
  const primary = await page.locator("#hero-cta-primary").boundingBox();
  const secondary = await page.locator("#hero-cta-secondary").boundingBox();
  expect(primary!.y).toBeCloseTo(secondary!.y, 0);
  expect(primary!.height).toBeGreaterThanOrEqual(44);
});

test("a phone held sideways gets the page unpinned, every step readable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 750, height: 330 });
  await page.goto("/");
  await expect(page.locator("#hero")).toHaveAttribute("data-static", "");
  for (const stage of landing.loop.stages) {
    await expect(page.locator("#hero").getByText(stage.body)).toBeVisible();
  }
  // No wheel either: the hobby cards lie in a plain grid.
  await expect(page.locator("#off-the-clock")).not.toHaveAttribute(
    "data-wheel"
  );

  // Turned back upright, the story is pinned again.
  await page.setViewportSize({ width: 390, height: 664 });
  await expect(page.locator("#hero")).not.toHaveAttribute("data-static");
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the loop's steps are readable without scrolling effects", async ({
    page,
  }) => {
    await page.goto("/");
    for (const stage of landing.loop.stages) {
      await expect(page.locator("#hero").getByText(stage.body)).toBeVisible();
    }
  });
});
