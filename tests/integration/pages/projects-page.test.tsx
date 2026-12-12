/**
 * Integration: the /projects page (async Server Component) rendered with
 * real data from an in-memory Postgres, together with the real
 * <ProjectFilters /> and <ProjectCard /> client components.
 *
 * Filtering and sorting happen on the server from `searchParams`, so a
 * "navigation" here means: click a filter, read the URL the router was
 * pushed to, then render the page again for that URL.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { screen, within, cleanup } from "@testing-library/react";
import ProjectsPage, { metadata, revalidate } from "@/app/projects/page";
import { getTestDb, seedProjects, type TestDb } from "@/tests/helpers/test-db";
import {
  getCurrentUrl,
  setPathname,
  setSearchParams,
} from "@/tests/mocks/next-navigation";
import { renderServerComponent } from "@/tests/helpers/render";
import { projectCatalog } from "@/tests/fixtures/projects";
import personal from "@/data/personal.json";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

let testDb: TestDb;

/** Renders /projects for a query string, the way Next would for that URL. */
async function visit(query = "") {
  cleanup();
  const params = new URLSearchParams(query);
  setPathname("/projects");
  setSearchParams(params);
  return renderServerComponent(
    ProjectsPage({ searchParams: Promise.resolve(Object.fromEntries(params)) })
  );
}

/** Follows the URL the router was last pushed to. */
async function followNavigation() {
  return visit(getCurrentUrl().split("?")[1] ?? "");
}

/** The titles of the project cards, in page order. */
const projectTitles = () =>
  screen
    .queryAllByRole("link", { name: /^View project: / })
    .map((card) => within(card).getByRole("heading", { level: 2 }).textContent);

const countLabel = () =>
  screen.getByText(/^Showing \d+ projects?$/).textContent;

beforeAll(async () => {
  testDb = await getTestDb();
  await testDb.reset();
  await seedProjects(testDb.db, projectCatalog);
});

beforeEach(() => {
  setPathname("/projects");
});

describe("/projects page", () => {
  describe("route config", () => {
    it("revalidates hourly (ISR)", () => {
      expect(revalidate).toBe(3600);
    });

    it("exports title, description and canonical URL", () => {
      expect(metadata.title).toBe("Projects");
      expect(metadata.description).toMatch(/React, Next\.js, React Native/);
      expect(metadata.alternates?.canonical).toBe("/projects");
    });
  });

  describe("default view", () => {
    it("renders the page heading", async () => {
      await visit();
      expect(
        screen.getByRole("heading", { level: 1, name: "All Projects" })
      ).toBeInTheDocument();
    });

    it("lists every visible project, newest first", async () => {
      await visit();
      expect(projectTitles()).toEqual([
        "Portfolio Site", // 2025-06-01
        "CLI Toolkit", // 2024-08-05
        "Fitness Tracker", // 2024-03-10
        "Kanban Board", // 2023-11-20
      ]);
      expect(countLabel()).toBe("Showing 4 projects");
    });

    it("never shows hidden projects", async () => {
      await visit();
      expect(screen.queryByText("Secret Prototype")).not.toBeInTheDocument();
      expect(
        document.getElementById("project-card-secret-prototype")
      ).toBeNull();
    });

    it("links every card to its detail page", async () => {
      await visit();
      expect(
        screen.getByRole("link", { name: "View project: Kanban Board" })
      ).toHaveAttribute("href", "/projects/kanban-board");
    });

    it("embeds BreadcrumbList structured data", async () => {
      await visit();
      const script = document.querySelector(
        'script[type="application/ld+json"]'
      );
      const jsonLd = JSON.parse(script?.textContent ?? "{}");
      expect(jsonLd["@type"]).toBe("BreadcrumbList");
      expect(jsonLd.itemListElement).toEqual([
        expect.objectContaining({
          position: 1,
          name: "Home",
          item: personal.seo.siteUrl,
        }),
        expect.objectContaining({
          position: 2,
          name: "Projects",
          item: `${personal.seo.siteUrl}/projects`,
        }),
      ]);
    });
  });

  describe("filtering and sorting from the URL", () => {
    it("sort=oldest reverses the order", async () => {
      await visit("sort=oldest");
      expect(projectTitles()).toEqual([
        "Kanban Board",
        "Fitness Tracker",
        "CLI Toolkit",
        "Portfolio Site",
      ]);
    });

    it.each([
      ["react-js", ["Kanban Board"]],
      ["react-native", ["Fitness Tracker"]],
      ["next-js", ["Portfolio Site"]],
    ])("category=%s shows only that category", async (category, titles) => {
      await visit(`category=${category}`);
      expect(projectTitles()).toEqual(titles);
      expect(countLabel()).toBe("Showing 1 project");
    });

    it("favorites=true shows only favorites", async () => {
      await visit("favorites=true");
      expect(projectTitles()).toEqual(["Portfolio Site", "Kanban Board"]);
    });

    it("combines category, favorites and sort", async () => {
      await visit("category=react-js&favorites=true&sort=oldest");
      expect(projectTitles()).toEqual(["Kanban Board"]);
    });

    it("shows an empty state when nothing matches", async () => {
      await visit("category=react-native&favorites=true");
      expect(
        screen.getByRole("heading", { name: "No projects found" })
      ).toBeInTheDocument();
      expect(
        screen.getByText("Try adjusting your filters to see more projects.")
      ).toBeInTheDocument();
      expect(countLabel()).toBe("Showing 0 projects");
    });

    it("treats an unknown category as matching nothing", async () => {
      await visit("category=vue");
      expect(projectTitles()).toEqual([]);
    });

    it("ignores favorites values other than 'true'", async () => {
      await visit("favorites=yes");
      expect(projectTitles()).toHaveLength(4);
    });
  });

  describe("using the filter controls", () => {
    it("clicking a category narrows the list", async () => {
      const { user } = await visit();
      await user.click(screen.getByRole("button", { name: "React Native" }));

      await followNavigation();

      expect(projectTitles()).toEqual(["Fitness Tracker"]);
      expect(
        screen.getByRole("button", { name: "React Native" })
      ).toHaveAttribute("aria-pressed", "true");
    });

    it("toggling favorites, then sort, composes the filters", async () => {
      let { user } = await visit();
      await user.click(screen.getByRole("button", { name: /Favorites/ }));
      ({ user } = await followNavigation());
      await user.click(
        screen.getByRole("button", { name: "Sort by oldest first" })
      );
      await followNavigation();

      expect(getCurrentUrl()).toBe("/projects?favorites=true&sort=oldest");
      expect(projectTitles()).toEqual(["Kanban Board", "Portfolio Site"]);
    });

    it("'All' clears the category filter", async () => {
      const { user } = await visit("category=next-js");
      expect(projectTitles()).toEqual(["Portfolio Site"]);

      await user.click(screen.getByRole("button", { name: "All" }));
      await followNavigation();

      expect(projectTitles()).toHaveLength(4);
    });
  });

  it("renders category badges that match the data", async () => {
    await visit();
    const card = screen.getByRole("link", {
      name: "View project: Fitness Tracker",
    });
    // The category leads the meta line; the stack is a list of tags.
    expect(card.querySelector(".meta")).toHaveTextContent("React Native");
    expect(within(card).getByText("Expo")).toHaveClass("tag");
  });
});
