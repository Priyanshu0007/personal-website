/**
 * Unit tests for the admin <ProjectForm /> modal. Server actions are mocked.
 *
 * Note: the form's <label>s are not linked to their inputs (no htmlFor),
 * so fields are found by placeholder / role.
 */
import { describe, it, expect, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import ProjectForm from "@/components/admin/ProjectForm";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";

type ActionResult = { success?: boolean; error?: unknown };

const actions = vi.hoisted(() => ({
  createProject: vi.fn(async (_data: unknown): Promise<ActionResult> => ({
    success: true,
  })),
  updateProject: vi.fn(
    async (_id: number, _data: unknown): Promise<ActionResult> => ({
      success: true,
    })
  ),
}));
vi.mock("@/actions/admin", () => actions);

const existing = {
  id: 42,
  slug: "kanban-board",
  title: "Kanban Board",
  description: "Drag and drop.",
  longDescription: "A long description.",
  category: "react-native" as const,
  techStack: ["React", "dnd-kit"],
  images: ["https://cdn.jsdelivr.net/1.png", "https://cdn.jsdelivr.net/2.png"],
  thumbnail: "https://cdn.jsdelivr.net/thumb.png",
  liveUrl: "https://kanban.example.com",
  githubUrl: "",
  isFavorite: true,
  featured: false,
  createdAt: "2024-11-20",
  highlights: ["Realtime sync"],
  hide: false,
};

const field = {
  title: () => screen.getByPlaceholderText("My Awesome Project"),
  slug: () => screen.getByPlaceholderText("my-awesome-project"),
  category: () => screen.getByRole("combobox"),
  description: () => screen.getByPlaceholderText("Brief project description…"),
  longDescription: () =>
    screen.getByPlaceholderText("Detailed project description…"),
  thumbnail: () =>
    screen.getByPlaceholderText("https://cdn.example.com/thumb.png"),
  image: () => screen.getByPlaceholderText("Paste image URL…"),
  tech: () => screen.getByPlaceholderText("React, TypeScript, …"),
  highlight: () => screen.getByPlaceholderText("Key achievement or feature…"),
  liveUrl: () => screen.getByPlaceholderText("https://myproject.com"),
  githubUrl: () => screen.getByPlaceholderText("https://github.com/…"),
};

/** The "Add" button that sits next to a given input. */
const addButtonFor = (input: HTMLElement) =>
  within(input.parentElement as HTMLElement).getByRole("button", {
    name: "Add",
  });

/** A flag's switch: a real checkbox named by its label. */
const toggleBox = (label: string) =>
  screen.getByRole("checkbox", { name: label });
const isChecked = (label: string) =>
  (toggleBox(label) as HTMLInputElement).checked;

describe("<ProjectForm />", () => {
  describe("create mode", () => {
    it("is titled 'New Project' with empty fields and defaults", () => {
      renderWithUser(<ProjectForm onClose={vi.fn()} />);

      expect(
        screen.getByRole("heading", { name: "New Project" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Create Project" })
      ).toBeInTheDocument();
      expect(field.title()).toHaveValue("");
      expect(field.category()).toHaveValue("react-js");
      expect(isChecked("Featured")).toBe(false);
      expect(isChecked("Favorite")).toBe(false);
      expect(isChecked("Hidden")).toBe(false);
    });

    it("offers every project category", () => {
      renderWithUser(<ProjectForm onClose={vi.fn()} />);
      const values = Array.from(
        field.category().querySelectorAll("option")
      ).map((o) => o.value);
      expect(values).toEqual(["react-js", "react-native", "next-js", "other"]);
    });

    it("sanitises the slug as you type", async () => {
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);
      await user.type(field.slug(), "My App v2.0");
      expect(field.slug()).toHaveValue("my-app-v2-0");
    });

    it("previews the thumbnail once a URL is entered", async () => {
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);
      expect(
        screen.queryByRole("img", { name: "Thumbnail preview" })
      ).not.toBeInTheDocument();

      await user.type(field.thumbnail(), "https://cdn.jsdelivr.net/t.png");

      expect(
        screen.getByRole("img", { name: "Thumbnail preview" })
      ).toHaveAttribute("src", "https://cdn.jsdelivr.net/t.png");
    });

    it("submits a complete payload, converting empty optional URLs to null", async () => {
      const onClose = vi.fn();
      const { user } = renderWithUser(<ProjectForm onClose={onClose} />);

      await user.type(field.title(), "Weather App");
      await user.type(field.slug(), "weather-app");
      await user.selectOptions(field.category(), "next-js");
      await user.type(field.description(), "Short");
      await user.type(field.longDescription(), "Long");
      await user.type(field.thumbnail(), "https://cdn.jsdelivr.net/t.png");
      await user.type(field.tech(), "Next.js{Enter}");
      await user.click(toggleBox("Featured"));
      await user.click(screen.getByRole("button", { name: "Create Project" }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(actions.createProject).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Weather App",
          slug: "weather-app",
          category: "next-js",
          description: "Short",
          longDescription: "Long",
          thumbnail: "https://cdn.jsdelivr.net/t.png",
          techStack: ["Next.js"],
          featured: true,
          isFavorite: false,
          hide: false,
          liveUrl: null,
          githubUrl: null,
        })
      );
      expect(actions.updateProject).not.toHaveBeenCalled();
      expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    });
  });

  describe("list fields", () => {
    it("adds tech with the Add button or Enter, trimming whitespace", async () => {
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);

      await user.type(field.tech(), "  React  ");
      await user.click(addButtonFor(field.tech()));
      await user.type(field.tech(), "TypeScript{Enter}");

      expect(screen.getByText("React")).toBeInTheDocument();
      expect(screen.getByText("TypeScript")).toBeInTheDocument();
      expect(field.tech()).toHaveValue("");
    });

    it("pressing Enter in the tech field does not submit the form", async () => {
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);
      await user.type(field.tech(), "Vue{Enter}");
      expect(actions.createProject).not.toHaveBeenCalled();
    });

    it("ignores blank tech, image and highlight entries", async () => {
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);

      await user.type(field.tech(), "   ");
      await user.click(addButtonFor(field.tech()));
      await user.type(field.image(), "   ");
      await user.click(addButtonFor(field.image()));
      await user.type(field.highlight(), "   {Enter}");

      expect(
        screen.queryAllByRole("button", { name: /^Remove / })
      ).toHaveLength(0);
      expect(
        screen.queryByRole("img", { name: /Preview/ })
      ).not.toBeInTheDocument();
    });

    it("removes a tech from its tag", async () => {
      const { user } = renderWithUser(
        <ProjectForm initialData={existing} onClose={vi.fn()} />
      );
      const tag = screen.getByText("dnd-kit");

      await user.click(
        within(tag).getByRole("button", { name: "Remove dnd-kit" })
      );

      expect(screen.queryByText("dnd-kit")).not.toBeInTheDocument();
      expect(screen.getByText("React")).toBeInTheDocument();
    });

    it("adds and removes screenshot URLs with previews", async () => {
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);

      await user.type(field.image(), "https://cdn.jsdelivr.net/a.png");
      await user.click(addButtonFor(field.image()));
      await user.type(field.image(), "https://cdn.jsdelivr.net/b.png");
      await user.click(addButtonFor(field.image()));

      expect(screen.getByRole("img", { name: "Preview 1" })).toHaveAttribute(
        "src",
        "https://cdn.jsdelivr.net/a.png"
      );
      expect(
        screen.getByRole("img", { name: "Preview 2" })
      ).toBeInTheDocument();

      const firstPreview = screen
        .getByRole("img", { name: "Preview 1" })
        .closest(".group");
      await user.click(
        within(firstPreview as HTMLElement).getByRole("button", {
          name: "Remove screenshot 1",
        })
      );

      expect(screen.getByRole("img", { name: "Preview 1" })).toHaveAttribute(
        "src",
        "https://cdn.jsdelivr.net/b.png"
      );
      expect(
        screen.queryByRole("img", { name: "Preview 2" })
      ).not.toBeInTheDocument();
    });

    it("adds highlights with Enter and removes them", async () => {
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);

      await user.type(field.highlight(), "Lighthouse 100{Enter}");
      await user.type(field.highlight(), "Offline support");
      await user.click(addButtonFor(field.highlight()));

      const list = screen.getByRole("list");
      expect(within(list).getAllByRole("listitem")).toHaveLength(2);

      await user.click(
        within(
          within(list).getAllByRole("listitem")[0] as HTMLElement
        ).getByRole("button")
      );

      expect(within(list).getAllByRole("listitem")).toHaveLength(1);
      expect(within(list).getByText("Offline support")).toBeInTheDocument();
    });
  });

  describe("toggles", () => {
    it.each(["Featured", "Favorite", "Hidden"])(
      "toggles %s on and off",
      async (label) => {
        const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);
        await user.click(toggleBox(label));
        expect(isChecked(label)).toBe(true);
        await user.click(toggleBox(label));
        expect(isChecked(label)).toBe(false);
      }
    );
  });

  describe("edit mode", () => {
    it("is titled 'Edit Project' and prefills every field", () => {
      renderWithUser(<ProjectForm initialData={existing} onClose={vi.fn()} />);

      expect(
        screen.getByRole("heading", { name: "Edit Project" })
      ).toBeInTheDocument();
      expect(field.title()).toHaveValue("Kanban Board");
      expect(field.slug()).toHaveValue("kanban-board");
      expect(field.category()).toHaveValue("react-native");
      expect(field.liveUrl()).toHaveValue("https://kanban.example.com");
      expect(screen.getByText("Realtime sync")).toBeInTheDocument();
      expect(screen.getAllByRole("img", { name: /Preview \d/ })).toHaveLength(
        2
      );
      expect(isChecked("Favorite")).toBe(true);
      expect(isChecked("Featured")).toBe(false);
    });

    it("calls updateProject with the project id", async () => {
      const onClose = vi.fn();
      const { user } = renderWithUser(
        <ProjectForm initialData={existing} onClose={onClose} />
      );

      await user.clear(field.title());
      await user.type(field.title(), "Kanban Pro");
      await user.click(screen.getByRole("button", { name: "Update Project" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(actions.updateProject).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          title: "Kanban Pro",
          githubUrl: null,
          liveUrl: "https://kanban.example.com",
        })
      );
      expect(actions.createProject).not.toHaveBeenCalled();
    });

    it("treats initial data without an id as a new project", () => {
      const { id: _id, ...withoutId } = existing;
      renderWithUser(<ProjectForm initialData={withoutId} onClose={vi.fn()} />);
      expect(
        screen.getByRole("heading", { name: "New Project" })
      ).toBeInTheDocument();
    });
  });

  describe("errors and saving", () => {
    it("renders server field errors next to their fields and stays open", async () => {
      actions.createProject.mockResolvedValueOnce({
        error: {
          slug: ["Slug must be lowercase with hyphens only"],
          techStack: ["At least one tech is required"],
          thumbnail: ["Must be a valid URL"],
        },
      });
      const onClose = vi.fn();
      const { user } = renderWithUser(<ProjectForm onClose={onClose} />);

      await user.click(screen.getByRole("button", { name: "Create Project" }));

      expect(
        await screen.findByText("Slug must be lowercase with hyphens only")
      ).toBeInTheDocument();
      expect(
        screen.getByText("At least one tech is required")
      ).toBeInTheDocument();
      expect(screen.getByText("Must be a valid URL")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(mockRouter.refresh).not.toHaveBeenCalled();
    });

    it("shows 'Saving…' and disables submit while saving", async () => {
      let resolve: (value: ActionResult) => void = () => {};
      actions.createProject.mockImplementationOnce(
        () => new Promise((r) => (resolve = r))
      );
      const { user } = renderWithUser(<ProjectForm onClose={vi.fn()} />);

      await user.click(screen.getByRole("button", { name: "Create Project" }));
      expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();

      resolve({ success: true });
      await waitFor(() =>
        expect(screen.queryByText("Saving…")).not.toBeInTheDocument()
      );
    });
  });

  it("reports a save that throws and lets the admin try again", async () => {
    const onClose = vi.fn();
    actions.createProject.mockRejectedValueOnce(new Error("duplicate key"));
    const { user } = renderWithUser(<ProjectForm onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Create Project" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn.t be saved.*slug/i
    );
    expect(onClose).not.toHaveBeenCalled();

    // The button works again, and a good save clears the message.
    await user.click(screen.getByRole("button", { name: "Create Project" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  describe("closing", () => {
    it("closes from Cancel without saving", async () => {
      const onClose = vi.fn();
      const { user } = renderWithUser(<ProjectForm onClose={onClose} />);
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(actions.createProject).not.toHaveBeenCalled();
    });

    it("locks page scrolling while mounted", () => {
      const { unmount } = renderWithUser(<ProjectForm onClose={vi.fn()} />);
      expect(document.body.style.overflow).toBe("hidden");
      unmount();
      expect(document.body.style.overflow).toBe("");
    });
  });
});
