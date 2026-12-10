import { describe, it, expect, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import ProjectFilters from "@/components/ui/ProjectFilters";
import {
  mockRouter,
  setPathname,
  setSearchParams,
} from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";

const categoryButton = (name: string) =>
  screen.getByRole("button", { name, pressed: undefined });

beforeEach(() => {
  setPathname("/projects");
});

describe("<ProjectFilters />", () => {
  describe("rendering", () => {
    it("groups the category and secondary filters accessibly", () => {
      renderWithUser(<ProjectFilters />);
      expect(
        screen.getByRole("group", { name: "Filter by category" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("group", { name: "Other filters" })
      ).toBeInTheDocument();
    });

    it("renders All, React JS, React Native and Next.js category buttons", () => {
      renderWithUser(<ProjectFilters />);
      const group = screen.getByRole("group", { name: "Filter by category" });
      expect(
        Array.from(group.querySelectorAll("button")).map((b) => b.textContent)
      ).toEqual(["All", "React JS", "React Native", "Next.js"]);
    });

    it("marks 'All' as pressed when no category is selected", () => {
      renderWithUser(<ProjectFilters />);
      expect(categoryButton("All")).toHaveAttribute("aria-pressed", "true");
      expect(categoryButton("React JS")).toHaveAttribute(
        "aria-pressed",
        "false"
      );
    });

    it.each([
      ["react-js", "React JS"],
      ["react-native", "React Native"],
      ["next-js", "Next.js"],
    ])("marks the category from the URL (%s) as pressed", (value, label) => {
      setSearchParams({ category: value });
      renderWithUser(<ProjectFilters />);
      expect(categoryButton(label)).toHaveAttribute("aria-pressed", "true");
      expect(categoryButton("All")).toHaveAttribute("aria-pressed", "false");
    });

    it("reflects the favorites filter from the URL", () => {
      setSearchParams({ favorites: "true" });
      renderWithUser(<ProjectFilters />);
      expect(screen.getByRole("button", { name: /Favorites/ })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
    });

    it("shows 'Newest First' by default and offers to sort by oldest", () => {
      renderWithUser(<ProjectFilters />);
      const sort = screen.getByRole("button", { name: "Sort by oldest first" });
      expect(sort).toHaveTextContent("Newest First");
    });

    it("shows 'Oldest First' when sort=oldest and offers to sort by newest", () => {
      setSearchParams({ sort: "oldest" });
      renderWithUser(<ProjectFilters />);
      const sort = screen.getByRole("button", { name: "Sort by newest first" });
      expect(sort).toHaveTextContent("Oldest First");
    });
  });

  describe("interactions", () => {
    it("selecting a category pushes it into the URL without scrolling", async () => {
      const { user } = renderWithUser(<ProjectFilters />);
      await user.click(categoryButton("React Native"));

      expect(mockRouter.push).toHaveBeenCalledWith(
        "/projects?category=react-native",
        {
          scroll: false,
        }
      );
    });

    it("selecting 'All' removes the category param", async () => {
      setSearchParams({ category: "next-js" });
      const { user } = renderWithUser(<ProjectFilters />);
      await user.click(categoryButton("All"));

      expect(mockRouter.push).toHaveBeenCalledWith("/projects?", {
        scroll: false,
      });
    });

    it("keeps unrelated params when changing the category", async () => {
      setSearchParams({ sort: "oldest", favorites: "true" });
      const { user } = renderWithUser(<ProjectFilters />);
      await user.click(categoryButton("Next.js"));

      const [href] = mockRouter.push.mock.calls[0] ?? [];
      const params = new URL(href ?? "", "http://x").searchParams;
      expect(params.get("category")).toBe("next-js");
      expect(params.get("sort")).toBe("oldest");
      expect(params.get("favorites")).toBe("true");
    });

    it("toggles the favorites filter on", async () => {
      const { user } = renderWithUser(<ProjectFilters />);
      await user.click(screen.getByRole("button", { name: /Favorites/ }));
      expect(mockRouter.push).toHaveBeenCalledWith("/projects?favorites=true", {
        scroll: false,
      });
    });

    it("toggles the favorites filter off", async () => {
      setSearchParams({ favorites: "true", category: "react-js" });
      const { user } = renderWithUser(<ProjectFilters />);
      await user.click(screen.getByRole("button", { name: /Favorites/ }));
      expect(mockRouter.push).toHaveBeenCalledWith(
        "/projects?category=react-js",
        {
          scroll: false,
        }
      );
    });

    it("flips the sort order newest → oldest → newest", async () => {
      const { user, rerender } = renderWithUser(<ProjectFilters />);

      await user.click(
        screen.getByRole("button", { name: "Sort by oldest first" })
      );
      expect(mockRouter.push).toHaveBeenLastCalledWith(
        "/projects?sort=oldest",
        {
          scroll: false,
        }
      );

      // The mock router applied the new URL; re-render to read it.
      rerender(<ProjectFilters />);
      await user.click(
        screen.getByRole("button", { name: "Sort by newest first" })
      );
      expect(mockRouter.push).toHaveBeenLastCalledWith(
        "/projects?sort=newest",
        {
          scroll: false,
        }
      );
    });

    it("builds URLs from the current pathname", async () => {
      setPathname("/work");
      const { user } = renderWithUser(<ProjectFilters />);
      await user.click(categoryButton("React JS"));
      expect(mockRouter.push).toHaveBeenCalledWith("/work?category=react-js", {
        scroll: false,
      });
    });
  });
});
