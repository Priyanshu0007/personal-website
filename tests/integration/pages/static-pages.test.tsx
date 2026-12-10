/**
 * Integration: the landing page (/), /uses and /resume rendered with real
 * data. The landing page's streamed sections (featured projects, latest
 * blogs) read from a real in-memory Postgres.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import Home, { revalidate as homeRevalidate } from "@/app/page";
import UsesPage, { metadata as usesMetadata } from "@/app/uses/page";
import ResumePage, { metadata as resumeMetadata } from "@/app/resume/page";
import { getLandingData, getPersonalData } from "@/lib/data";
import {
  getTestDb,
  seedBlogs,
  seedProjects,
  type TestDb,
} from "@/tests/helpers/test-db";
import {
  prerenderToDocument,
  renderServerComponent,
} from "@/tests/helpers/render";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));
// The PDF engine (WASM) is covered by its own unit tests; stub it here.
vi.mock("@/app/resume/ResumeViewerWrapper", () => ({
  default: ({ resumeUrl }: { resumeUrl: string }) => (
    <div data-testid="resume-viewer" data-url={resumeUrl} />
  ),
}));

const landing = getLandingData();
const personal = getPersonalData();

let testDb: TestDb;

beforeAll(async () => {
  testDb = await getTestDb();
});

const section = (id: string) => document.getElementById(id) as HTMLElement;

describe("Landing page (/)", () => {
  beforeEach(async () => {
    await testDb.reset();
    await seedProjects(testDb.db, [
      buildProject({ slug: "star", title: "Star Project", featured: true }),
      buildProject({ slug: "also-star", title: "Also Star", featured: true }),
      buildProject({ slug: "plain", title: "Plain Project", featured: false }),
      buildProject({
        slug: "hidden-star",
        title: "Hidden Star",
        featured: true,
        hide: true,
      }),
    ]);
    await seedBlogs(testDb.db, [
      buildBlog({ id: "b1", title: "Blog One", date: "2025-04-01" }),
      buildBlog({ id: "b2", title: "Blog Two", date: "2025-03-01" }),
      buildBlog({ id: "b3", title: "Blog Three", date: "2025-02-01" }),
      buildBlog({ id: "b4", title: "Blog Four", date: "2025-01-01" }),
    ]);
  });

  it("is regenerated hourly (ISR)", () => {
    expect(homeRevalidate).toBe(3600);
  });

  it("renders the hero from landing.json with both calls to action", async () => {
    await renderServerComponent(Home());

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: new RegExp(landing.hero.name),
      })
    ).toBeInTheDocument();
    expect(screen.getByText(landing.hero.tagline)).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: new RegExp(landing.hero.ctaPrimary.label),
      })
    ).toHaveAttribute("href", landing.hero.ctaPrimary.href);
    expect(
      screen.getByRole("link", {
        name: new RegExp(landing.hero.ctaSecondary.label),
      })
    ).toHaveAttribute("href", landing.hero.ctaSecondary.href);
    expect(
      screen.getByAltText(`Profile picture of ${landing.hero.name}`)
    ).toBeInTheDocument();
  });

  it("renders the about section with experience stats and skills", async () => {
    await renderServerComponent(Home());
    const about = within(section("about"));

    expect(about.getByText(landing.about.experience.years)).toBeInTheDocument();
    expect(
      about.getByText(landing.about.experience.projects)
    ).toBeInTheDocument();
    for (const skill of landing.about.skills) {
      expect(about.getAllByText(skill).length).toBeGreaterThan(0);
    }
  });

  it("streams in only visible featured projects from the database", async () => {
    await prerenderToDocument(await Home());
    const featured = within(section("featured-projects"));

    expect(featured.getByText("Star Project")).toBeInTheDocument();
    expect(featured.getByText("Also Star")).toBeInTheDocument();
    expect(featured.queryByText("Plain Project")).not.toBeInTheDocument();
    expect(featured.queryByText("Hidden Star")).not.toBeInTheDocument();
    expect(
      featured.getByRole("link", { name: /View All Projects/i })
    ).toHaveAttribute("href", "/projects");
  });

  it("streams in the three newest blogs", async () => {
    await prerenderToDocument(await Home());
    const blogs = within(section("latest-blogs"));

    expect(blogs.getByText("Blog One")).toBeInTheDocument();
    expect(blogs.getByText("Blog Two")).toBeInTheDocument();
    expect(blogs.getByText("Blog Three")).toBeInTheDocument();
    expect(blogs.queryByText("Blog Four")).not.toBeInTheDocument();
  });

  it("renders hobbies, the contact form and social links", async () => {
    await renderServerComponent(Home());

    const beyond = within(section("beyond-code"));
    for (const hobby of landing.beyondCode.hobbies) {
      expect(beyond.getByText(hobby.title)).toBeInTheDocument();
    }

    const contact = within(section("contact"));
    expect(contact.getByLabelText("Name")).toBeInTheDocument();
    expect(
      contact.getByRole("button", { name: /Send Message/ })
    ).toBeInTheDocument();
    const hrefs = contact
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        personal.socials.linkedin,
        personal.socials.github,
      ])
    );
  });

  it("still renders the static sections when the database is empty", async () => {
    await testDb.reset();
    await renderServerComponent(Home());

    expect(screen.getByText(landing.hero.tagline)).toBeInTheDocument();
    expect(section("featured-projects")).toBeInTheDocument();
    expect(
      within(section("featured-projects")).queryAllByRole("article")
    ).toHaveLength(0);
  });
});

describe("/uses", () => {
  it("exports SEO metadata with a canonical URL", () => {
    expect(usesMetadata.title).toBe("Uses");
    expect(usesMetadata.alternates?.canonical).toBe("/uses");
  });

  it("renders every tool category with its items", async () => {
    await renderServerComponent(UsesPage());

    expect(
      screen.getByRole("heading", { level: 1, name: "What I Use" })
    ).toBeInTheDocument();
    const categories = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(categories).toEqual(
      expect.arrayContaining([
        "Development",
        "AI Tools",
        "Design",
        "Gaming",
        "Fitness",
      ])
    );
    expect(
      screen.getByRole("heading", { level: 3, name: "Claude Code" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Development icon" })
    ).toHaveTextContent("⚡");
  });

  it("embeds breadcrumb JSON-LD pointing at the site URL", async () => {
    const { container } = await renderServerComponent(UsesPage());
    const ld = container.querySelector('script[type="application/ld+json"]');
    const data = JSON.parse(ld?.textContent ?? "{}");

    expect(data["@type"]).toBe("BreadcrumbList");
    expect(data.itemListElement[1]).toMatchObject({
      position: 2,
      name: "Uses",
      item: `${personal.seo.siteUrl}/uses`,
    });
  });
});

describe("/resume", () => {
  it("exports SEO metadata with a canonical URL", () => {
    expect(resumeMetadata.title).toBe("Resume");
    expect(resumeMetadata.alternates?.canonical).toBe("/resume");
  });

  it("renders the heading, actions, viewer and a contact form", async () => {
    const { container } = await renderServerComponent(ResumePage());

    expect(
      screen.getByRole("heading", { level: 1, name: "My Resume" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("resume-viewer")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Get in Touch" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Send Message/ })
    ).toBeInTheDocument();

    const ld = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')
        ?.textContent ?? "{}"
    );
    expect(ld.itemListElement[1].item).toBe(`${personal.seo.siteUrl}/resume`);
  });
});
