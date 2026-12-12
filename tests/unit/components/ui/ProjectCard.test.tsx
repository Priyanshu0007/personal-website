import { describe, it, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import ProjectCard from "@/components/ui/ProjectCard";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { buildProject } from "@/tests/fixtures/projects";
import { renderWithUser } from "@/tests/helpers/render";
import type { Project } from "@/types";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const project = buildProject({
  slug: "kanban-board",
  title: "Kanban Board",
  description: "Drag-and-drop task management.",
  category: "react-js",
  createdAt: "2024-11-20",
  techStack: ["React", "TypeScript", "dnd-kit"],
  thumbnail: "https://cdn.jsdelivr.net/kanban.png",
});

function renderCard(overrides: Partial<Project> = {}, as?: "h2" | "h3") {
  return renderWithUser(
    <ProjectCard project={{ ...project, ...overrides }} as={as} />
  );
}

describe("<ProjectCard />", () => {
  describe("link", () => {
    it("links to the project detail page with a descriptive label", () => {
      renderCard();
      const link = screen.getByRole("link", {
        name: "View project: Kanban Board",
      });
      expect(link).toHaveAttribute("href", "/projects/kanban-board");
      expect(link).toHaveAttribute("id", "project-card-kanban-board");
    });

    it("prefetches, keeps scroll position and uses the forward view transition", () => {
      renderCard();
      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("data-prefetch", "true");
      expect(link).toHaveAttribute("data-scroll", "false");
      expect(link).toHaveAttribute("data-transition-types", "nav-forward");
    });

    it("tracks PROJECT_VIEW and navigates on click", async () => {
      const { user } = renderCard();
      await user.click(screen.getByRole("link"));

      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.PROJECT_VIEW,
        {
          project_slug: "kanban-board",
          project_name: "Kanban Board",
        }
      );
      expect(mockRouter.push).toHaveBeenCalledWith("/projects/kanban-board");
    });
  });

  describe("content", () => {
    it("renders the title as an h3 by default and h2 on request", () => {
      const { unmount } = renderCard();
      expect(
        screen.getByRole("heading", { level: 3, name: "Kanban Board" })
      ).toBeInTheDocument();
      unmount();

      renderCard({}, "h2");
      expect(
        screen.getByRole("heading", { level: 2, name: "Kanban Board" })
      ).toBeInTheDocument();
    });

    it("renders the description and a 'View details' affordance", () => {
      renderCard();
      expect(
        screen.getByText("Drag-and-drop task management.")
      ).toBeInTheDocument();
      expect(screen.getByText("View details")).toBeInTheDocument();
    });

    it("formats createdAt as 'Mon YYYY'", () => {
      renderCard({ createdAt: "2024-11-20T12:00:00" });
      expect(screen.getByText("Nov 2024")).toBeInTheDocument();
    });

    it("renders the thumbnail lazily with a blur placeholder", () => {
      renderCard();
      const img = screen.getByRole("img", {
        name: "Thumbnail for Kanban Board",
      });
      expect(img).toHaveAttribute("src", "https://cdn.jsdelivr.net/kanban.png");
      expect(img).toHaveAttribute("loading", "lazy");
      expect(img).toHaveAttribute("data-placeholder", "blur");
    });

    it("omits the image when there is no thumbnail", () => {
      renderCard({ thumbnail: "" });
      expect(
        screen.queryByRole("img", { name: /Thumbnail/ })
      ).not.toBeInTheDocument();
    });
  });

  describe("category", () => {
    it.each([
      ["react-js", "React JS"],
      ["react-native", "React Native"],
      ["next-js", "Next.js"],
      ["other", "Other"],
    ] as const)("shows %s as '%s'", (category, label) => {
      renderCard({ category });
      expect(screen.getByText(label)).toBeInTheDocument();
    });
  });

  describe("stage tint", () => {
    it.each([
      [0, "bg-world"],
      [1, "bg-primary-soft"],
      [2, "bg-steel"],
      [3, "bg-signal-soft"],
      [4, "bg-world"],
    ])("cycles by index (%i → %s)", (index, tone) => {
      const { container } = renderWithUser(
        <ProjectCard project={buildProject()} index={index} />
      );
      expect(container.querySelector(".shot-stage")).toHaveClass(tone);
    });
  });

  describe("favorite badge", () => {
    it("is shown for favorite projects", () => {
      renderCard({ isFavorite: true });
      expect(
        screen
          .getByRole("img", { name: "Favorite project" })
          .querySelector("svg")
      ).toBeInTheDocument();
    });

    it("is hidden otherwise", () => {
      renderCard({ isFavorite: false });
      expect(
        screen.queryByRole("img", { name: "Favorite project" })
      ).not.toBeInTheDocument();
    });
  });

  describe("tech stack", () => {
    it("lists every tech when there are 4 or fewer", () => {
      renderCard({ techStack: ["A", "B", "C", "D"] });
      for (const tech of ["A", "B", "C", "D"]) {
        expect(screen.getByText(tech)).toBeInTheDocument();
      }
      expect(screen.queryByText(/^\+\d+$/)).not.toBeInTheDocument();
    });

    it("shows the first 4 techs and a '+N' counter for the rest", () => {
      renderCard({ techStack: ["A", "B", "C", "D", "E", "F", "G"] });
      const article = screen.getByRole("article");
      expect(within(article).getByText("D")).toBeInTheDocument();
      expect(within(article).queryByText("E")).not.toBeInTheDocument();
      expect(within(article).getByText("+3")).toBeInTheDocument();
    });
  });

  describe("live screenshot", () => {
    it("carries no canvas outside the /projects scene", () => {
      renderCard();
      expect(document.querySelector("canvas")).toBeNull();
    });

    it("adds a decorative canvas for its scene layer", () => {
      renderWithUser(<ProjectCard project={project} layer={3} />);
      const canvas = document.querySelector("canvas.shot-canvas");
      expect(canvas).toHaveAttribute("data-layer", "3");
      expect(canvas).toHaveAttribute("aria-hidden", "true");
      expect(canvas?.closest(".shot-img")).not.toBeNull();
    });

    it("lifts on hover rather than tilting", () => {
      renderCard();
      expect(screen.getByRole("link")).toHaveClass("card-lift");
      expect(document.querySelector(".shot-tilt")).toBeNull();
    });
  });
});
