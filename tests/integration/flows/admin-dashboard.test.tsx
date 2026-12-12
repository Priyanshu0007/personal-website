/**
 * Integration: an admin manages content through the dashboard.
 *
 * The real <AdminDashboardClient />, <ProjectForm /> and <BlogForm /> call
 * the real Server Actions, which write to a real in-memory Postgres.
 * `router.refresh()` is wired to re-query the database and re-render the
 * dashboard, as a Server Component refresh would.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { screen, within, waitFor } from "@testing-library/react";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import { projects as projectsTable, blogs as blogsTable } from "@/db/schema";
import {
  getTestDb,
  seedBlogs,
  seedProjects,
  type TestDb,
} from "@/tests/helpers/test-db";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);

let testDb: TestDb;

async function loadDashboardData() {
  const projects = await testDb.db
    .select()
    .from(projectsTable)
    .orderBy(projectsTable.id);
  const blogs = await testDb.db.select().from(blogsTable);
  return { projects, blogs };
}

/** Renders the dashboard and makes router.refresh() re-render it from the DB. */
async function renderDashboard() {
  const view = renderWithUser(
    <AdminDashboardClient {...await loadDashboardData()} />
  );
  mockRouter.refresh.mockImplementation(() => {
    void loadDashboardData().then((data) =>
      view.rerender(<AdminDashboardClient {...data} />)
    );
  });
  return view;
}

const card = (title: string) =>
  screen
    .getByRole("heading", { name: title })
    .closest(".admin-row") as HTMLElement;

const section = (name: "Projects" | "Blogs") =>
  screen
    .getByRole("heading", { name: new RegExp(`^${name} \\(`) })
    .closest("section") as HTMLElement;

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.spyOn(window.history, "back").mockImplementation(() => {});
  await seedProjects(testDb.db, [
    buildProject({ slug: "alpha", title: "Alpha", techStack: ["React"] }),
    buildProject({ slug: "beta", title: "Beta" }),
  ]);
  await seedBlogs(testDb.db, [
    buildBlog({ id: "first-post", title: "First Post" }),
  ]);
});

describe("Admin dashboard flows", () => {
  it("creates a project end to end", async () => {
    const { user } = await renderDashboard();

    await user.click(
      within(section("Projects")).getByRole("button", { name: "Add project" })
    );
    await user.type(screen.getByPlaceholderText("My Awesome Project"), "Gamma");
    await user.type(screen.getByPlaceholderText("my-awesome-project"), "gamma");
    await user.type(
      screen.getByPlaceholderText("Brief project description…"),
      "Third project"
    );
    await user.type(
      screen.getByPlaceholderText("Detailed project description…"),
      "Longer text"
    );
    await user.type(
      screen.getByPlaceholderText("https://cdn.example.com/thumb.png"),
      "https://cdn.jsdelivr.net/g.png"
    );
    await user.type(
      screen.getByPlaceholderText("React, TypeScript, …"),
      "Svelte{Enter}"
    );
    await user.click(screen.getByRole("button", { name: "Create Project" }));

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Projects (3)" })
      ).toBeInTheDocument()
    );
    expect(
      screen.queryByRole("heading", { name: "New Project" })
    ).not.toBeInTheDocument();
    expect(within(card("Gamma")).getByText("Live")).toBeInTheDocument();

    const { projects } = await loadDashboardData();
    expect(projects.at(-1)).toMatchObject({
      slug: "gamma",
      techStack: ["Svelte"],
      liveUrl: null,
      githubUrl: null,
    });
  });

  it("shows server-side validation errors and saves nothing", async () => {
    const { user } = await renderDashboard();

    await user.click(
      within(section("Projects")).getByRole("button", { name: "Add project" })
    );
    await user.click(screen.getByRole("button", { name: "Create Project" }));

    expect(await screen.findByText("Title is required")).toBeInTheDocument();
    expect(
      screen.getByText("At least one tech is required")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "New Project" })
    ).toBeInTheDocument();
    expect((await loadDashboardData()).projects).toHaveLength(2);
  });

  it("refuses a duplicate slug at the database level", async () => {
    const { user } = await renderDashboard();

    await user.click(
      within(card("Beta")).getByRole("button", { name: "Edit" })
    );
    const slug = screen.getByPlaceholderText("my-awesome-project");
    await user.clear(slug);
    await user.type(slug, "alpha");

    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    await user.click(screen.getByRole("button", { name: "Update Project" }));
    await waitFor(() => expect(unhandled).toHaveBeenCalled());
    process.off("unhandledRejection", unhandled);

    const { projects } = await loadDashboardData();
    expect(projects.map((p) => p.slug)).toEqual(["alpha", "beta"]);
  });

  it("edits a project", async () => {
    const { user } = await renderDashboard();

    await user.click(
      within(card("Alpha")).getByRole("button", { name: "Edit" })
    );
    const title = screen.getByPlaceholderText("My Awesome Project");
    await user.clear(title);
    await user.type(title, "Alpha Prime");
    await user.click(screen.getByRole("checkbox", { name: "Featured" }));
    await user.click(screen.getByRole("button", { name: "Update Project" }));

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Alpha Prime" })
      ).toBeInTheDocument()
    );
    expect(
      within(card("Alpha Prime")).getByText("Featured")
    ).toBeInTheDocument();
    const { projects } = await loadDashboardData();
    expect(projects[0]).toMatchObject({ title: "Alpha Prime", featured: true });
  });

  it("hides and re-publishes a project", async () => {
    const { user } = await renderDashboard();

    await user.click(
      within(card("Beta")).getByRole("button", { name: /^(Hide|Show)$/ })
    );
    await waitFor(() =>
      expect(within(card("Beta")).getByText("Hidden")).toBeInTheDocument()
    );

    await user.click(
      within(card("Beta")).getByRole("button", { name: /^(Hide|Show)$/ })
    );
    await waitFor(() =>
      expect(within(card("Beta")).getByText("Live")).toBeInTheDocument()
    );
  });

  it("deletes a project after confirmation", async () => {
    const { user } = await renderDashboard();

    await user.click(
      within(card("Alpha")).getByRole("button", { name: "Delete" })
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Alpha" })
      ).not.toBeInTheDocument()
    );
    expect(
      screen.getByRole("heading", { name: "Projects (1)" })
    ).toBeInTheDocument();
    expect((await loadDashboardData()).projects.map((p) => p.slug)).toEqual([
      "beta",
    ]);
  });

  it("keeps the project when deletion is cancelled", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    const { user } = await renderDashboard();

    await user.click(
      within(card("Alpha")).getByRole("button", { name: "Delete" })
    );

    expect((await loadDashboardData()).projects).toHaveLength(2);
    expect(card("Alpha")).toBeInTheDocument();
  });

  it("creates, edits, hides and deletes a blog", async () => {
    const { user } = await renderDashboard();

    // Create
    await user.click(
      within(section("Blogs")).getByRole("button", { name: "Add blog" })
    );
    await user.type(screen.getByPlaceholderText("my-blog-post"), "Second Post");
    await user.type(
      screen.getByPlaceholderText("Blog Post Title"),
      "Second Post"
    );
    await user.type(
      screen.getByPlaceholderText("https://medium.com/@you/article"),
      "https://dev.to/me/second"
    );
    await user.selectOptions(screen.getByRole("combobox"), "Dev.to");
    await user.type(
      screen.getByPlaceholderText("A short description of the blog post…"),
      "More words."
    );
    await user.click(screen.getByRole("button", { name: "Create Blog" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Blogs (2)" })
      ).toBeInTheDocument()
    );
    expect(
      (await loadDashboardData()).blogs.find((b) => b.id === "second-post")
    ).toMatchObject({
      platform: "Dev.to",
      url: "https://dev.to/me/second",
    });

    // Edit
    await user.click(
      within(card("Second Post")).getByRole("button", { name: "Edit" })
    );
    const title = screen.getByPlaceholderText("Blog Post Title");
    await user.clear(title);
    await user.type(title, "Second Post (updated)");
    await user.click(screen.getByRole("button", { name: "Update Blog" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Second Post (updated)" })
      ).toBeInTheDocument()
    );

    // Hide
    await user.click(
      within(card("Second Post (updated)")).getByRole("button", {
        name: /^(Hide|Show)$/,
      })
    );
    await waitFor(() =>
      expect(
        within(card("Second Post (updated)")).getByText("Hidden")
      ).toBeInTheDocument()
    );

    // Delete
    await user.click(
      within(card("Second Post (updated)")).getByRole("button", {
        name: "Delete",
      })
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Blogs (1)" })
      ).toBeInTheDocument()
    );
    expect((await loadDashboardData()).blogs.map((b) => b.id)).toEqual([
      "first-post",
    ]);
  });

  it("cancelling a form writes nothing and closes the modal", async () => {
    const { user } = await renderDashboard();

    await user.click(
      within(section("Blogs")).getByRole("button", { name: "Add blog" })
    );
    await user.type(
      screen.getByPlaceholderText("Blog Post Title"),
      "Never saved"
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByRole("heading", { name: "New Blog" })
    ).not.toBeInTheDocument();
    expect((await loadDashboardData()).blogs).toHaveLength(1);
  });
});
