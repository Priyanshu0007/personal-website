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

    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent(landing.hero.headlineLead);
    // Every rotating word is announced once, in the sr-only list.
    expect(h1).toHaveTextContent(landing.hero.rotatingWords.join(", "));
    expect(screen.getByText(landing.hero.summary)).toBeInTheDocument();
    expect(document.getElementById("hero-cta-primary")).toHaveAttribute(
      "href",
      landing.hero.ctaPrimary.href
    );
    expect(document.getElementById("hero-cta-secondary")).toHaveAttribute(
      "href",
      landing.hero.ctaSecondary.href
    );
    for (const item of landing.hero.meta) {
      expect(screen.getByText(item.value)).toBeInTheDocument();
    }
  });

  it("server-renders the mosaic still and ships the intro loader", async () => {
    await renderServerComponent(Home());

    const mosaic = document.querySelector(".mosaic") as HTMLElement;
    expect(mosaic).toHaveAttribute("aria-hidden", "true");
    expect(
      mosaic.querySelectorAll("svg.mosaic-still path").length
    ).toBeGreaterThan(10);
    expect(mosaic.querySelector("canvas")).toBeInTheDocument();
    expect(screen.getByTestId("intro-loader")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("renders the statement and every proof number", async () => {
    await renderServerComponent(Home());
    const about = within(section("about"));

    expect(about.getByText(landing.statement.eyebrow)).toBeInTheDocument();
    for (const item of landing.proof) {
      expect(about.getByText(item.value)).toBeInTheDocument();
      expect(about.getByText(item.label)).toBeInTheDocument();
    }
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
    expect(work.getByText("1/2")).toBeInTheDocument();
    expect(document.getElementById("view-all-projects")).toHaveAttribute(
      "href",
      "/projects"
    );
  });

  it("renders the four loop stages with their tools", async () => {
    await renderServerComponent(Home());
    const loop = within(section("how-i-work"));

    for (const stage of landing.loop.stages) {
      expect(loop.getAllByText(stage.title).length).toBeGreaterThan(0);
      expect(loop.getAllByText(stage.body).length).toBeGreaterThan(0);
    }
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

  it("renders the hobby folders and the contact form", async () => {
    await renderServerComponent(Home());

    const hobbies = within(section("off-the-clock"));
    for (const hobby of landing.offTheClock.hobbies) {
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
