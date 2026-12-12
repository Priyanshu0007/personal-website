/**
 * Unit tests for <AdminDashboardClient />. Server actions and both form
 * modals are mocked. The real CRUD flow is in
 * tests/integration/flows/admin-dashboard.test.tsx.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, within, act } from "@testing-library/react";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";

const actions = vi.hoisted(() => ({
  toggleProjectVisibility: vi.fn(async () => {}),
  toggleBlogVisibility: vi.fn(async () => {}),
  deleteProject: vi.fn(async () => ({ success: true })),
  deleteBlog: vi.fn(async () => ({ success: true })),
}));
vi.mock("@/actions/admin", () => actions);

vi.mock("@/components/admin/ProjectForm", () => ({
  default: ({
    initialData,
    onClose,
  }: {
    initialData?: Record<string, unknown>;
    onClose: () => void;
  }) => (
    <div role="dialog" aria-label="project form">
      <pre data-testid="project-initial">
        {JSON.stringify(initialData ?? null)}
      </pre>
      <button onClick={onClose}>close project form</button>
    </div>
  ),
}));

vi.mock("@/components/admin/BlogForm", () => ({
  default: ({
    initialData,
    isEditing,
    onClose,
  }: {
    initialData?: Record<string, unknown>;
    isEditing?: boolean;
    onClose: () => void;
  }) => (
    <div role="dialog" aria-label="blog form">
      <pre data-testid="blog-initial">
        {JSON.stringify(initialData ?? null)}
      </pre>
      <span data-testid="blog-editing">{String(isEditing)}</span>
      <button onClick={onClose}>close blog form</button>
    </div>
  ),
}));

const projects = [
  buildProject({
    id: 1,
    slug: "alpha",
    title: "Alpha",
    category: "react-js",
    featured: true,
    liveUrl: null,
    githubUrl: null,
  }),
  buildProject({
    id: 2,
    slug: "beta",
    title: "Beta",
    category: "next-js",
    hide: true,
    thumbnail: "",
  }),
];
const blogs = [
  buildBlog({
    id: "post-a",
    title: "Post A",
    platform: "Medium",
    date: "2025-01-01",
  }),
  buildBlog({ id: "post-b", title: "Post B", platform: "Dev.to", hide: true }),
];

const sections = () => {
  const [projectsSection, blogsSection] = Array.from(
    document.querySelectorAll("section")
  );
  if (!projectsSection || !blogsSection)
    throw new Error("sections not rendered");
  return { projectsSection, blogsSection };
};

/** The row (admin-row) that contains the given title. */
const card = (title: string) =>
  screen
    .getByRole("heading", { name: title })
    .closest(".admin-row") as HTMLElement;

const renderDashboard = (p = projects, b = blogs) =>
  renderWithUser(<AdminDashboardClient projects={p} blogs={b} />);

let confirmSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
  window.history.replaceState(null, "");
});

describe("<AdminDashboardClient />", () => {
  describe("lists", () => {
    it("shows counts in the section headings", () => {
      renderDashboard();
      expect(
        screen.getByRole("heading", { name: "Projects (2)" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Blogs (2)" })
      ).toBeInTheDocument();
    });

    it("shows slug, category and a featured star for projects", () => {
      renderDashboard();
      expect(within(card("Alpha")).getByText("/alpha")).toBeInTheDocument();
      expect(within(card("Alpha")).getByText("react-js")).toBeInTheDocument();
      expect(within(card("Alpha")).getByText("Featured")).toBeInTheDocument();
      expect(within(card("Beta")).getByText("/beta")).toBeInTheDocument();
      expect(
        within(card("Beta")).queryByText("Featured")
      ).not.toBeInTheDocument();
    });

    it("labels visible items Live and hidden ones Hidden", () => {
      renderDashboard();
      expect(within(card("Alpha")).getByText("Live")).toBeInTheDocument();
      expect(within(card("Beta")).getByText("Hidden")).toBeInTheDocument();
      expect(within(card("Post A")).getByText("Live")).toBeInTheDocument();
      expect(within(card("Post B")).getByText("Hidden")).toBeInTheDocument();
    });

    it("renders thumbnails only for projects that have one", () => {
      renderDashboard();
      expect(
        within(card("Alpha")).getByRole("img", { name: "Alpha" })
      ).toBeInTheDocument();
      expect(within(card("Beta")).queryByRole("img")).not.toBeInTheDocument();
    });

    it("shows platform and date for blogs", () => {
      renderDashboard();
      expect(
        within(card("Post A")).getByText("Medium · 2025-01-01")
      ).toBeInTheDocument();
    });

    it("shows empty states when there is no content", () => {
      renderDashboard([], []);
      expect(
        screen.getByText("No projects yet. Add one above!")
      ).toBeInTheDocument();
      expect(
        screen.getByText("No blogs yet. Add one above!")
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Projects (0)" })
      ).toBeInTheDocument();
    });
  });

  describe("visibility toggles", () => {
    it("toggles a project's visibility and refreshes", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(card("Beta")).getByRole("button", { name: /^(Hide|Show)$/ })
      );

      expect(actions.toggleProjectVisibility).toHaveBeenCalledWith(2, true);
      await waitFor(() => expect(mockRouter.refresh).toHaveBeenCalled());
    });

    it("toggles a blog's visibility and refreshes", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(card("Post A")).getByRole("button", { name: /^(Hide|Show)$/ })
      );

      expect(actions.toggleBlogVisibility).toHaveBeenCalledWith(
        "post-a",
        false
      );
      await waitFor(() => expect(mockRouter.refresh).toHaveBeenCalled());
    });
  });

  describe("deleting", () => {
    it("asks for confirmation before deleting a project", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(card("Alpha")).getByRole("button", { name: "Delete" })
      );

      expect(confirmSpy).toHaveBeenCalledWith(
        "Are you sure you want to delete this project?"
      );
      expect(actions.deleteProject).toHaveBeenCalledWith(1);
      await waitFor(() => expect(mockRouter.refresh).toHaveBeenCalled());
    });

    it("does nothing when the project deletion is cancelled", async () => {
      confirmSpy.mockReturnValue(false);
      const { user } = renderDashboard();
      await user.click(
        within(card("Alpha")).getByRole("button", { name: "Delete" })
      );

      expect(actions.deleteProject).not.toHaveBeenCalled();
      expect(mockRouter.refresh).not.toHaveBeenCalled();
    });

    it("shows a busy, disabled Delete button while deleting", async () => {
      let resolve: () => void = () => {};
      actions.deleteProject.mockImplementationOnce(
        () => new Promise((r) => (resolve = () => r({ success: true })))
      );
      const { user } = renderDashboard();
      await user.click(
        within(card("Alpha")).getByRole("button", { name: "Delete" })
      );

      const busy = within(card("Alpha")).getByRole("button", {
        name: "Deleting",
      });
      expect(busy).toBeDisabled();
      // Other rows stay usable.
      expect(
        within(card("Beta")).getByRole("button", { name: "Delete" })
      ).toBeEnabled();

      await act(async () => resolve());
      expect(
        within(card("Alpha")).getByRole("button", { name: "Delete" })
      ).toBeEnabled();
    });

    it("asks for confirmation before deleting a blog", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(card("Post B")).getByRole("button", { name: "Delete" })
      );

      expect(confirmSpy).toHaveBeenCalledWith(
        "Are you sure you want to delete this blog?"
      );
      expect(actions.deleteBlog).toHaveBeenCalledWith("post-b");
      await waitFor(() => expect(mockRouter.refresh).toHaveBeenCalled());
    });

    it("does nothing when the blog deletion is cancelled", async () => {
      confirmSpy.mockReturnValue(false);
      const { user } = renderDashboard();
      await user.click(
        within(card("Post B")).getByRole("button", { name: "Delete" })
      );
      expect(actions.deleteBlog).not.toHaveBeenCalled();
    });
  });

  describe("modals", () => {
    it("opens an empty project form from 'Add project'", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(sections().projectsSection).getByRole("button", {
          name: "Add project",
        })
      );

      expect(
        screen.getByRole("dialog", { name: "project form" })
      ).toBeInTheDocument();
      expect(screen.getByTestId("project-initial")).toHaveTextContent("null");
    });

    it("opens the project form prefilled for editing, with null URLs as ''", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(card("Alpha")).getByRole("button", { name: "Edit" })
      );

      const initial = JSON.parse(
        screen.getByTestId("project-initial").textContent ?? "null"
      );
      expect(initial).toMatchObject({
        id: 1,
        slug: "alpha",
        liveUrl: "",
        githubUrl: "",
      });
    });

    it("opens an empty blog form in create mode", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(sections().blogsSection).getByRole("button", {
          name: "Add blog",
        })
      );

      expect(
        screen.getByRole("dialog", { name: "blog form" })
      ).toBeInTheDocument();
      expect(screen.getByTestId("blog-initial")).toHaveTextContent("null");
      expect(screen.getByTestId("blog-editing")).toHaveTextContent("false");
    });

    it("opens the blog form in edit mode with the blog's data", async () => {
      const { user } = renderDashboard();
      await user.click(
        within(card("Post A")).getByRole("button", { name: "Edit" })
      );

      expect(screen.getByTestId("blog-editing")).toHaveTextContent("true");
      expect(
        JSON.parse(screen.getByTestId("blog-initial").textContent ?? "{}")
      ).toMatchObject({
        id: "post-a",
      });
    });

    it("pushes a history entry so the browser Back button closes the modal", async () => {
      const pushState = vi.spyOn(window.history, "pushState");
      const { user } = renderDashboard();
      await user.click(
        within(card("Alpha")).getByRole("button", { name: "Edit" })
      );

      expect(pushState).toHaveBeenCalledWith({ adminModal: true }, "");

      act(() => {
        window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
      });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("pops its history entry when closed from inside the modal", async () => {
      const back = vi
        .spyOn(window.history, "back")
        .mockImplementation(() => {});
      const { user } = renderDashboard();
      await user.click(
        within(card("Post A")).getByRole("button", { name: "Edit" })
      );
      expect(window.history.state).toEqual({ adminModal: true });

      await user.click(screen.getByRole("button", { name: "close blog form" }));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(back).toHaveBeenCalledTimes(1);
    });

    it("does not go back in history if there is no modal entry", async () => {
      const back = vi
        .spyOn(window.history, "back")
        .mockImplementation(() => {});
      vi.spyOn(window.history, "pushState").mockImplementation(() => {});
      const { user } = renderDashboard();
      await user.click(
        within(sections().projectsSection).getByRole("button", {
          name: "Add project",
        })
      );

      await user.click(
        screen.getByRole("button", { name: "close project form" })
      );

      expect(back).not.toHaveBeenCalled();
    });

    it("opening a second modal after closing starts from a clean state", async () => {
      vi.spyOn(window.history, "back").mockImplementation(() => {});
      const { user } = renderDashboard();
      await user.click(
        within(card("Alpha")).getByRole("button", { name: "Edit" })
      );
      await user.click(
        screen.getByRole("button", { name: "close project form" })
      );
      await user.click(
        within(sections().projectsSection).getByRole("button", {
          name: "Add project",
        })
      );

      expect(screen.getByTestId("project-initial")).toHaveTextContent("null");
    });
  });
});
