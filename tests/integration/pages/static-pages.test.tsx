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
    // The open-source section asks GET /api/open-source from the browser;
    // that route has its own tests, so here the request just never answers.
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {}))
    );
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

    const h1 = screen.getByRole("heading", { level: 1 });
    for (const line of landing.hero.headline) {
      expect(h1).toHaveTextContent(line);
    }
    expect(screen.getByText(landing.hero.eyebrow)).toBeInTheDocument();
    expect(screen.getByText(landing.hero.summary)).toBeInTheDocument();
    expect(document.getElementById("hero-cta-primary")).toHaveAttribute(
      "href",
      landing.hero.ctaPrimary.href
    );
    expect(document.getElementById("hero-cta-secondary")).toHaveAttribute(
      "href",
      landing.hero.ctaSecondary.href
    );
  });

  it("server-renders the world still and ships the intro loader", async () => {
    await renderServerComponent(Home());

    const view = document.querySelector(".world-view") as HTMLElement;
    expect(view).toHaveAttribute("aria-hidden", "true");
    expect(
      view.querySelectorAll("svg.world-still-wide polygon").length
    ).toBeGreaterThan(50);
    expect(view.querySelector("canvas")).toBeInTheDocument();
    expect(screen.getByTestId("intro-loader")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("walks through the four loop stages inside the hero", async () => {
    await renderServerComponent(Home());
    // Hidden until the page scrolls past the headline.
    const nav = within(
      section("hero").querySelector(
        `nav[aria-label="${landing.loop.eyebrow}"]`
      ) as HTMLElement
    );

    for (const stage of landing.loop.stages) {
      expect(nav.getByText(stage.title)).toBeInTheDocument();
      expect(nav.getByText(stage.body)).toBeInTheDocument();
    }
  });

  it("renders the statement", async () => {
    await renderServerComponent(Home());
    const about = within(section("about"));

    expect(about.getByText(landing.statement.eyebrow)).toBeInTheDocument();
    expect(about.getByText(landing.statement.text)).toBeInTheDocument();
  });

  it("server-renders the open-source section waiting on the API route", async () => {
    await prerenderToDocument(Home());
    const os = within(section("open-source"));

    expect(
      os.getByRole("heading", { level: 2, name: landing.openSource.heading })
    ).toBeInTheDocument();
    // The numbers are never baked into the page: the browser reads them
    // from GET /api/open-source after hydration.
    expect(section("open-source")).toHaveAttribute("aria-busy", "true");
    expect(os.getAllByText("Loading")).toHaveLength(3);
    expect(fetch).not.toHaveBeenCalled();
    expect(document.getElementById("open-source-profile")).toHaveAttribute(
      "href",
      personal.socials.github
    );
  });

  it("asks every question in the dark panel", async () => {
    await renderServerComponent(Home());
    const questions = within(section("questions"));

    expect(
      questions.getByRole("heading", {
        level: 2,
        name: landing.questions.headingLead,
      })
    ).toBeInTheDocument();
    for (const item of landing.questions.items) {
      expect(questions.getByText(item)).toBeInTheDocument();
    }
  });

  it("streams in only visible featured projects from the database", async () => {
    await prerenderToDocument(Home());
    const work = within(section("work"));

    expect(work.getByText("Star Project")).toBeInTheDocument();
    expect(work.getByText("Also Star")).toBeInTheDocument();
    expect(work.queryByText("Plain Project")).not.toBeInTheDocument();
    expect(work.queryByText("Hidden Star")).not.toBeInTheDocument();
    expect(work.getByText("01 / 02")).toBeInTheDocument();
    expect(document.getElementById("view-all-projects")).toHaveAttribute(
      "href",
      "/projects"
    );
  });

  it("streams in the four newest blogs", async () => {
    await testDb.reset();
    await seedBlogs(testDb.db, [
      buildBlog({ id: "b1", title: "Blog One", date: "2025-05-01" }),
      buildBlog({ id: "b2", title: "Blog Two", date: "2025-04-01" }),
      buildBlog({ id: "b3", title: "Blog Three", date: "2025-03-01" }),
      buildBlog({ id: "b4", title: "Blog Four", date: "2025-02-01" }),
      buildBlog({ id: "b5", title: "Blog Five", date: "2025-01-01" }),
    ]);
    await prerenderToDocument(Home());
    const blogs = within(section("latest-blogs"));

    for (const title of ["Blog One", "Blog Two", "Blog Three", "Blog Four"]) {
      expect(blogs.getByText(title)).toBeInTheDocument();
    }
    expect(blogs.queryByText("Blog Five")).not.toBeInTheDocument();
    expect(document.getElementById("view-all-blogs")).toHaveAttribute(
      "href",
      "/blogs"
    );
  });

  it("renders the hobby cards and the contact form", async () => {
    await renderServerComponent(Home());

    const hobbies = within(section("off-the-clock"));
    for (const hobby of landing.offTheClock.hobbies) {
      expect(
        hobbies.getByRole("heading", { level: 3, name: hobby.title })
      ).toBeInTheDocument();
      expect(hobbies.getByText(hobby.description)).toBeInTheDocument();
    }

    const contact = within(section("contact"));
    expect(
      contact.getByRole("heading", { level: 2, name: landing.contact.heading })
    ).toBeInTheDocument();
    expect(contact.getByLabelText("Name")).toBeInTheDocument();
    expect(
      contact.getByRole("button", { name: /Send Message/ })
    ).toBeInTheDocument();
  });

  it("still renders the static sections when the database is empty", async () => {
    await testDb.reset();
    await prerenderToDocument(Home());

    expect(screen.getByText(landing.hero.summary)).toBeInTheDocument();
    expect(section("work")).toBeInTheDocument();
    expect(within(section("work")).queryAllByRole("article")).toHaveLength(0);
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
      screen.getByRole("img", { name: "Development icon" }).querySelector("svg")
    ).toBeInTheDocument();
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
