/**
 * Unit tests for the admin <BlogForm /> modal. Server actions are mocked.
 *
 * Note: the form's <label>s are not linked to their inputs (no htmlFor),
 * so fields are found by placeholder / role.
 */
import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import BlogForm from "@/components/admin/BlogForm";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";

const actions = vi.hoisted(() => ({
  createBlog: vi.fn(
    async (
      _data: unknown
    ): Promise<{ success?: boolean; error?: unknown }> => ({
      success: true,
    })
  ),
  updateBlog: vi.fn(
    async (
      _id: string,
      _data: unknown
    ): Promise<{ success?: boolean; error?: unknown }> => ({
      success: true,
    })
  ),
}));
vi.mock("@/actions/admin", () => actions);

const existing = {
  id: "existing-post",
  title: "Existing Post",
  url: "https://medium.com/@me/existing",
  platform: "Dev.to",
  date: "2025-03-01",
  description: "Already published.",
  hide: true,
};

const field = {
  id: () => screen.getByPlaceholderText("my-blog-post"),
  title: () => screen.getByPlaceholderText("Blog Post Title"),
  url: () => screen.getByPlaceholderText("https://medium.com/@you/article"),
  description: () =>
    screen.getByPlaceholderText("A short description of the blog post…"),
  cover: () =>
    screen.getByPlaceholderText(
      "https://miro.medium.com/v2/resize:fit:1200/cover.png"
    ),
  platform: () => screen.getByRole("combobox"),
  date: () => document.querySelector<HTMLInputElement>('input[type="date"]'),
};

const hiddenCheckbox = () =>
  screen.getByRole("checkbox", { name: "Hidden" }) as HTMLInputElement;

describe("<BlogForm />", () => {
  describe("create mode", () => {
    it("is titled 'New Blog' with a 'Create Blog' submit button", () => {
      renderWithUser(<BlogForm onClose={vi.fn()} />);
      expect(
        screen.getByRole("heading", { name: "New Blog" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Create Blog" })
      ).toBeInTheDocument();
    });

    it("starts with sensible defaults (Medium, visible)", () => {
      renderWithUser(<BlogForm onClose={vi.fn()} />);
      expect(field.platform()).toHaveValue("Medium");
      expect(field.title()).toHaveValue("");
      expect(field.date()?.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(hiddenCheckbox()).not.toBeChecked();
    });

    it("offers every supported platform", () => {
      renderWithUser(<BlogForm onClose={vi.fn()} />);
      const options = Array.from(
        field.platform().querySelectorAll("option")
      ).map((o) => o.value);
      expect(options).toEqual([
        "Medium",
        "Dev.to",
        "Hashnode",
        "Personal",
        "Other",
      ]);
    });

    it("turns the ID into a URL-safe slug as you type", async () => {
      const { user } = renderWithUser(<BlogForm onClose={vi.fn()} />);
      await user.type(field.id(), "My Post_2025!");
      expect(field.id()).toHaveValue("my-post-2025-");
    });

    it("submits every field to createBlog, then refreshes and closes", async () => {
      const onClose = vi.fn();
      const { user } = renderWithUser(<BlogForm onClose={onClose} />);

      await user.type(field.id(), "new-post");
      await user.type(field.title(), "New Post");
      await user.type(field.url(), "https://dev.to/me/new-post");
      await user.selectOptions(field.platform(), "Hashnode");
      await user.type(field.description(), "Fresh content.");
      await user.click(hiddenCheckbox());
      await user.click(screen.getByRole("button", { name: "Create Blog" }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(actions.createBlog).toHaveBeenCalledWith({
        id: "new-post",
        title: "New Post",
        url: "https://dev.to/me/new-post",
        platform: "Hashnode",
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        description: "Fresh content.",
        thumbnail: "",
        hide: true,
      });
      expect(actions.updateBlog).not.toHaveBeenCalled();
      expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    });
  });

  describe("cover image", () => {
    it("previews the cover and sends it with the blog", async () => {
      const { user } = renderWithUser(
        <BlogForm initialData={existing} isEditing onClose={vi.fn()} />
      );
      expect(field.cover()).toHaveValue("");
      expect(screen.queryByAltText("Cover preview")).not.toBeInTheDocument();

      await user.type(field.cover(), "https://miro.medium.com/cover.png");
      expect(screen.getByAltText("Cover preview")).toHaveAttribute(
        "src",
        "https://miro.medium.com/cover.png"
      );

      await user.click(screen.getByRole("button", { name: "Update Blog" }));
      await waitFor(() =>
        expect(actions.updateBlog).toHaveBeenCalledWith(
          "existing-post",
          expect.objectContaining({
            thumbnail: "https://miro.medium.com/cover.png",
          })
        )
      );
    });
  });

  describe("edit mode", () => {
    it("is titled 'Edit Blog', hides the ID field and prefills values", () => {
      renderWithUser(
        <BlogForm initialData={existing} isEditing onClose={vi.fn()} />
      );

      expect(
        screen.getByRole("heading", { name: "Edit Blog" })
      ).toBeInTheDocument();
      expect(
        screen.queryByPlaceholderText("my-blog-post")
      ).not.toBeInTheDocument();
      expect(field.title()).toHaveValue("Existing Post");
      expect(field.url()).toHaveValue("https://medium.com/@me/existing");
      expect(field.platform()).toHaveValue("Dev.to");
      expect(field.date()?.value).toBe("2025-03-01");
      expect(field.description()).toHaveValue("Already published.");
      expect(hiddenCheckbox()).toBeChecked();
    });

    it("calls updateBlog with the original id", async () => {
      const onClose = vi.fn();
      const { user } = renderWithUser(
        <BlogForm initialData={existing} isEditing onClose={onClose} />
      );

      await user.clear(field.title());
      await user.type(field.title(), "Renamed Post");
      await user.click(screen.getByRole("button", { name: "Update Blog" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(actions.updateBlog).toHaveBeenCalledWith(
        "existing-post",
        expect.objectContaining({ title: "Renamed Post", hide: true })
      );
      expect(actions.createBlog).not.toHaveBeenCalled();
    });
  });

  describe("validation errors", () => {
    it("renders server field errors and keeps the modal open", async () => {
      actions.createBlog.mockResolvedValueOnce({
        error: { url: ["Must be a valid URL"], title: ["Title is required"] },
      });
      const onClose = vi.fn();
      const { user } = renderWithUser(<BlogForm onClose={onClose} />);

      await user.click(screen.getByRole("button", { name: "Create Blog" }));

      expect(
        await screen.findByText("Must be a valid URL")
      ).toBeInTheDocument();
      expect(screen.getByText("Title is required")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(mockRouter.refresh).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Create Blog" })).toBeEnabled();
    });

    it("clears old errors when resubmitting", async () => {
      actions.createBlog.mockResolvedValueOnce({
        error: { title: ["Title is required"] },
      });
      const { user } = renderWithUser(<BlogForm onClose={vi.fn()} />);

      await user.click(screen.getByRole("button", { name: "Create Blog" }));
      await screen.findByText("Title is required");

      await user.click(screen.getByRole("button", { name: "Create Blog" }));
      await waitFor(() =>
        expect(screen.queryByText("Title is required")).not.toBeInTheDocument()
      );
    });
  });

  describe("saving state", () => {
    it("disables the submit button and shows 'Saving…' while the action runs", async () => {
      let resolve: (value: { success: boolean }) => void = () => {};
      actions.createBlog.mockImplementationOnce(
        () => new Promise((r) => (resolve = r))
      );
      const { user } = renderWithUser(<BlogForm onClose={vi.fn()} />);

      await user.click(screen.getByRole("button", { name: "Create Blog" }));

      expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
      resolve({ success: true });
      await waitFor(() =>
        expect(screen.queryByText("Saving…")).not.toBeInTheDocument()
      );
    });
  });

  it("reports a save that throws and lets the admin try again", async () => {
    const onClose = vi.fn();
    actions.createBlog.mockRejectedValueOnce(new Error("duplicate key"));
    const { user } = renderWithUser(<BlogForm onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Create Blog" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn.t be saved.*ID/i
    );
    expect(onClose).not.toHaveBeenCalled();

    // The button works again, and a good save clears the message.
    await user.click(screen.getByRole("button", { name: "Create Blog" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  describe("closing", () => {
    it.each(["Cancel", "Close"])(
      "calls onClose from the %s button without saving",
      async (label) => {
        const onClose = vi.fn();
        const { user } = renderWithUser(<BlogForm onClose={onClose} />);

        await user.click(screen.getByRole("button", { name: label }));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(actions.createBlog).not.toHaveBeenCalled();
      }
    );

    it("locks page scrolling while open and unlocks it on unmount", () => {
      const { unmount } = renderWithUser(<BlogForm onClose={vi.fn()} />);
      expect(document.body.style.overflow).toBe("hidden");
      unmount();
      expect(document.body.style.overflow).toBe("");
    });
  });

  it("toggles the hidden flag on and off", async () => {
    const { user } = renderWithUser(<BlogForm onClose={vi.fn()} />);
    await user.click(hiddenCheckbox());
    expect(hiddenCheckbox()).toBeChecked();
    await user.click(hiddenCheckbox());
    expect(hiddenCheckbox()).not.toBeChecked();
  });
});
