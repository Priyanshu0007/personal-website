/**
 * /projects: listing, filters, sorting, URL state and the empty state.
 */
import { test, expect } from "@/tests/e2e/fixtures/test";
import type { Page } from "@playwright/test";
import {
  hiddenProject,
  projectsNewestFirst,
  visibleProjects,
} from "@/tests/e2e/support/seed";

const cards = (page: Page) =>
  page.getByRole("link", { name: /^View project:/ });
const titles = async (page: Page) =>
  (
    await cards(page).evaluateAll((els) =>
      els.map((el) => el.getAttribute("aria-label"))
    )
  ).map((label) => label?.replace("View project: ", ""));
const showing = (page: Page, n: number) =>
  page.getByText(`Showing ${n} project${n === 1 ? "" : "s"}`);

test.describe("listing", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/projects");
  });

  test("shows every visible project, newest first", async ({ page }) => {
    await expect(page).toHaveTitle(/^Projects \|/);
    await expect(
      page.getByRole("heading", { level: 1, name: "All Projects" })
    ).toBeVisible();
    await expect(cards(page)).toHaveCount(visibleProjects.length);
    expect(await titles(page)).toEqual(projectsNewestFirst.map((p) => p.title));
    await expect(showing(page, visibleProjects.length)).toBeVisible();
  });

  test("never shows a hidden project", async ({ page }) => {
    await expect(page.getByText(hiddenProject.title)).toHaveCount(0);
  });

  test("cards show category, favourite star, and at most four technologies", async ({
    page,
  }) => {
    const orbit = page.getByRole("link", {
      name: "View project: Orbit Analytics",
    });
    await expect(
      orbit.getByText("Next.js", { exact: true }).first()
    ).toBeVisible();
    await expect(
      orbit.getByRole("img", { name: "Favorite project" })
    ).toBeVisible();
    // Five technologies: four badges plus "+1".
    await expect(orbit.getByText("+1", { exact: true })).toBeVisible();
    await expect(orbit.getByText("Tailwind", { exact: true })).toHaveCount(0);
    await expect(
      orbit.getByAltText("Thumbnail for Orbit Analytics")
    ).toBeVisible();

    const pulse = page.getByRole("link", {
      name: "View project: Pulse Fitness",
    });
    await expect(
      pulse.getByRole("img", { name: "Favorite project" })
    ).toHaveCount(0);
  });

  test("project card titles are h2 headings under the page h1", async ({
    page,
  }) => {
    await expect(
      page.getByRole("heading", { level: 2, name: "Orbit Analytics" })
    ).toBeVisible();
  });

  test("embeds breadcrumb structured data", async ({ page }) => {
    const ld = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const breadcrumb = ld
      .map((t) => JSON.parse(t))
      .find((d) => d["@type"] === "BreadcrumbList");
    expect(
      breadcrumb.itemListElement.map((i: { name: string }) => i.name)
    ).toEqual(["Home", "Projects"]);
  });
});

test.describe("filters", () => {
  test("category buttons filter the list and update the URL", async ({
    page,
  }) => {
    await page.goto("/projects");
    const all = page.locator("#filter-all");
    await expect(all).toHaveAttribute("aria-pressed", "true");

    for (const [category, button] of [
      ["react-js", "#filter-react-js"],
      ["react-native", "#filter-react-native"],
      ["next-js", "#filter-next-js"],
    ] as const) {
      await page.locator(button).click();
      await expect(page).toHaveURL(new RegExp(`category=${category}`));
      await expect(page.locator(button)).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await expect(all).toHaveAttribute("aria-pressed", "false");

      const expected = projectsNewestFirst.filter(
        (p) => p.category === category
      );
      await expect(cards(page)).toHaveCount(expected.length);
      expect(await titles(page)).toEqual(expected.map((p) => p.title));
      await expect(showing(page, expected.length)).toBeVisible();
    }

    await all.click();
    await expect(page).not.toHaveURL(/category=/);
    await expect(cards(page)).toHaveCount(visibleProjects.length);
  });

  test("favourites toggle shows only favourite projects", async ({ page }) => {
    await page.goto("/projects");
    const favorites = page.locator("#filter-favorites");

    await favorites.click();
    await expect(page).toHaveURL(/favorites=true/);
    await expect(favorites).toHaveAttribute("aria-pressed", "true");
    const expected = projectsNewestFirst
      .filter((p) => p.isFavorite)
      .map((p) => p.title);
    await expect(cards(page)).toHaveCount(expected.length);
    expect(await titles(page)).toEqual(expected);

    await favorites.click();
    await expect(page).not.toHaveURL(/favorites=/);
    await expect(cards(page)).toHaveCount(visibleProjects.length);
  });

  test("sort toggle switches between newest and oldest first", async ({
    page,
  }) => {
    await page.goto("/projects");
    const sort = page.locator("#filter-sort");
    await expect(sort).toHaveText(/Newest first/);
    await expect(sort).toHaveAccessibleName("Sort by oldest first");

    await sort.click();
    await expect(page).toHaveURL(/sort=oldest/);
    await expect(sort).toHaveText(/Oldest first/);
    await expect
      .poll(() => titles(page))
      .toEqual([...projectsNewestFirst].reverse().map((p) => p.title));

    await sort.click();
    await expect(page).toHaveURL(/sort=newest/);
    await expect
      .poll(() => titles(page))
      .toEqual(projectsNewestFirst.map((p) => p.title));
  });

  test("filters combine: category + favourites + oldest first", async ({
    page,
  }) => {
    // Each click waits for the URL to update. Clicking again before that
    // drops the earlier filter (the buttons read the not-yet-updated params).
    await page.goto("/projects");
    await page.locator("#filter-react-js").click();
    await expect(page).toHaveURL(/category=react-js/);
    await page.locator("#filter-favorites").click();
    await expect(page).toHaveURL(/favorites=true/);
    await page.locator("#filter-sort").click();

    await expect(page).toHaveURL(/sort=oldest/);
    const params = new URL(page.url()).searchParams;
    expect(params.get("category")).toBe("react-js");
    expect(params.get("favorites")).toBe("true");
    await expect(cards(page)).toHaveCount(1);
    expect(await titles(page)).toEqual(["Kanban Flow"]);
  });

  test("shows an empty state when nothing matches", async ({ page }) => {
    // The only "other" project is not a favourite.
    await page.goto("/projects?category=other&favorites=true");

    await expect(
      page.getByRole("heading", { name: "No projects found" })
    ).toBeVisible();
    await expect(
      page.getByText("Try adjusting your filters to see more projects.")
    ).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
  });

  test("a deep link restores the filters, and survives a reload", async ({
    page,
  }) => {
    await page.goto("/projects?category=react-native&sort=oldest");
    await expect(page.locator("#filter-react-native")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(page.locator("#filter-sort")).toHaveText(/Oldest first/);
    expect(await titles(page)).toEqual(["Pulse Fitness"]);

    await page.reload();
    await expect(page.locator("#filter-react-native")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(await titles(page)).toEqual(["Pulse Fitness"]);
  });

  test("browser back undoes the last filter change", async ({ page }) => {
    await page.goto("/projects");
    await page.locator("#filter-next-js").click();
    await expect(cards(page)).toHaveCount(1);
    await page.locator("#filter-react-js").click();
    await expect(page).toHaveURL(/category=react-js/);

    await page.goBack();
    await expect(page).toHaveURL(/category=next-js/);
    await expect(page.locator("#filter-next-js")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(cards(page)).toHaveCount(1);
  });

  test("an unknown category shows the empty state instead of failing", async ({
    page,
  }) => {
    const res = await page.goto("/projects?category=cobol");
    expect(res?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "No projects found" })
    ).toBeVisible();
  });

  test("filters work with the keyboard", async ({ page }) => {
    await page.goto("/projects");
    await page.locator("#filter-all").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#filter-react-js")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/category=react-js/);
    await expect(page.locator("#filter-react-js")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });
});

test("loading the filters doesn't replace the cards", async ({ page }) => {
  // A card swapped for a copy while the page wakes up loses the click that
  // lands on it, so the one in the served HTML has to be the one that stays.
  await page.addInitScript(() => {
    const seen = window as unknown as { firstCard?: Element };
    new MutationObserver((_, observer) => {
      const card = document.querySelector('a[aria-label^="View project"]');
      if (!card) return;
      seen.firstCard = card;
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/projects");
  await expect(page.getByRole("button", { name: "Next.js" })).toBeVisible();

  expect(
    await page.evaluate(
      () =>
        (window as unknown as { firstCard?: Element }).firstCard?.isConnected
    )
  ).toBe(true);
});
