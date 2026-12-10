/**
 * Integration: the protected admin pages (Server Components) with a real
 * in-memory Postgres. Only the NextAuth session lookup is mocked.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import AdminDashboard from "@/app/admin/page";
import LoginPage from "@/app/admin/login/page";
import {
  getTestDb,
  seedBlogs,
  seedProjects,
  type TestDb,
} from "@/tests/helpers/test-db";
import { renderServerComponent } from "@/tests/helpers/render";
import { isRedirectTo } from "@/tests/helpers/next-errors";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);

type Session = {
  user?: { name?: string | null; email?: string | null };
} | null;
const auth = vi.hoisted(() => ({
  getServerSession: vi.fn(async (): Promise<Session> => null),
}));
vi.mock("next-auth/next", () => auth);

const ADMIN_SESSION: Session = {
  user: { name: "Site Owner", email: "owner@test.dev" },
};

let testDb: TestDb;

beforeAll(async () => {
  testDb = await getTestDb();
});

beforeEach(async () => {
  await testDb.reset();
  auth.getServerSession.mockResolvedValue(null);
});

describe("/admin (dashboard)", () => {
  it("redirects anonymous visitors to the login page", async () => {
    await expect(AdminDashboard()).rejects.toSatisfy(
      isRedirectTo("/admin/login")
    );
  });

  it("checks the session with the app's auth options", async () => {
    auth.getServerSession.mockResolvedValue(ADMIN_SESSION);
    await renderServerComponent(AdminDashboard());
    expect(auth.getServerSession).toHaveBeenCalledWith(
      expect.objectContaining({ pages: { signIn: "/admin/login" } })
    );
  });

  it("greets the admin by name, falling back to email", async () => {
    auth.getServerSession.mockResolvedValue(ADMIN_SESSION);
    const { unmount } = await renderServerComponent(AdminDashboard());
    expect(screen.getByText("Site Owner")).toBeInTheDocument();
    unmount();

    auth.getServerSession.mockResolvedValue({
      user: { email: "owner@test.dev" },
    });
    await renderServerComponent(AdminDashboard());
    expect(screen.getByText("owner@test.dev")).toBeInTheDocument();
  });

  it("lists ALL projects (including hidden) in id order, and all blogs", async () => {
    await seedProjects(testDb.db, [
      buildProject({ title: "Zulu", slug: "zulu" }),
      buildProject({ title: "Alpha", slug: "alpha", hide: true }),
    ]);
    await seedBlogs(testDb.db, [
      buildBlog({ title: "Visible Post" }),
      buildBlog({ title: "Hidden Post", hide: true }),
    ]);
    auth.getServerSession.mockResolvedValue(ADMIN_SESSION);

    await renderServerComponent(AdminDashboard());

    expect(
      screen.getByRole("heading", { name: "Projects (2)" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Blogs (2)" })
    ).toBeInTheDocument();
    const projectTitles = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent)
      .filter((t) => t === "Zulu" || t === "Alpha");
    expect(projectTitles).toEqual(["Zulu", "Alpha"]);
    const alphaCard = screen
      .getByRole("heading", { name: "Alpha" })
      .closest(".glass-card") as HTMLElement;
    expect(within(alphaCard).getByText("HIDDEN")).toBeInTheDocument();
  });

  it("cleans stored thumbnail URLs before rendering", async () => {
    await seedProjects(testDb.db, [
      buildProject({
        title: "Dirty",
        thumbnail: ' "https://cdn.jsdelivr.net/d.png" ',
      }),
    ]);
    auth.getServerSession.mockResolvedValue(ADMIN_SESSION);

    await renderServerComponent(AdminDashboard());

    expect(screen.getByRole("img", { name: "Dirty" })).toHaveAttribute(
      "src",
      "https://cdn.jsdelivr.net/d.png"
    );
  });

  it("offers a logout button", async () => {
    auth.getServerSession.mockResolvedValue(ADMIN_SESSION);
    await renderServerComponent(AdminDashboard());
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument();
  });
});

describe("/admin/login", () => {
  it("sends already signed-in admins to the dashboard", async () => {
    auth.getServerSession.mockResolvedValue(ADMIN_SESSION);
    await expect(LoginPage()).rejects.toSatisfy(isRedirectTo("/admin"));
  });

  it("shows the login form to anonymous visitors", async () => {
    await renderServerComponent(LoginPage());
    expect(
      screen.getByRole("heading", { name: "Sign In" })
    ).toBeInTheDocument();
  });
});
