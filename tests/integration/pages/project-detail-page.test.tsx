/**
 * Integration: /projects/[slug] rendered from a real in-memory Postgres,
 * including metadata, static params, prev/next navigation and the
 * lazily-loaded media gallery.
 */
import { describe, it, expect, vi, beforeAll } from "vitest";
import { screen, within } from "@testing-library/react";
import ProjectDetailPage, {
  generateMetadata,
  generateStaticParams,
  revalidate,
} from "@/app/projects/[slug]/page";
import { getTestDb, seedProjects, type TestDb } from "@/tests/helpers/test-db";
import { renderServerComponent } from "@/tests/helpers/render";
import { isNotFoundError } from "@/tests/helpers/next-errors";
import { buildProject } from "@/tests/fixtures/projects";

vi.mock("@/db", () =>
  import("@/tests/helpers/test-db").then((m) => m.mockDbModule())
);
vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

const PROJECTS = [
  buildProject({
    slug: "first",
    title: "First Project",
    createdAt: "2025-03-01",
    category: "react-js",
  }),
  buildProject({
    slug: "weather",
    title: "Weather Now",
    createdAt: "2025-02-01",
    category: "next-js",
    description: "Hyper-local forecasts.",
    longDescription: "Paragraph one.\n\nParagraph two.",
    techStack: ["Next.js", "SWR", "Mapbox", "Vercel"],
    highlights: ["Lighthouse 100", "Offline mode"],
    images: [
      "https://cdn.jsdelivr.net/w1.png",
      "https://cdn.jsdelivr.net/w2.png",
    ],
    liveUrl: "https://weather.example.com",
    githubUrl: "https://github.com/test/weather",
    isFavorite: true,
  }),
  buildProject({
    slug: "no-links",
    title: "No Links",
    createdAt: "2025-01-01",
    category: "other",
    liveUrl: null,
    githubUrl: null,
    highlights: [],
    images: [],
  }),
  buildProject({ slug: "draft", title: "Draft", hide: true }),
];

let testDb: TestDb;

beforeAll(async () => {
  testDb = await getTestDb();
  await testDb.reset();
  await seedProjects(testDb.db, PROJECTS);
});

describe("/projects/[slug]", () => {
  it("revalidates hourly (ISR)", () => {
    expect(revalidate).toBe(3600);
  });

  describe("generateStaticParams", () => {
    it("pre-renders every visible project", async () => {
      const slugs = (await generateStaticParams()).map((p) => p.slug).sort();
      expect(slugs).toEqual(["first", "no-links", "weather"]);
    });
  });

  describe("generateMetadata", () => {
    it("describes the project with its top 3 technologies", async () => {
      const meta = await generateMetadata(params("weather"));
      expect(meta.title).toBe("Weather Now");
      expect(meta.description).toBe(
        "Hyper-local forecasts. Built by Priyanshu Gupta with Next.js, SWR, Mapbox."
      );
      expect(meta.keywords).toEqual(
        expect.arrayContaining(["Weather Now", "Vercel"])
      );
      expect(meta.alternates?.canonical).toBe("/projects/weather");
      expect(meta.openGraph).toMatchObject({
        type: "article",
        images: ["https://cdn.jsdelivr.net/w1.png"],
      });
    });

    it("leaves the image to the generated card when there are no screenshots", async () => {
      const meta = await generateMetadata(params("no-links"));
      // Even an empty `images` stops Next from using opengraph-image.tsx.
      expect(meta.openGraph).not.toHaveProperty("images");
    });

    it.each(["missing", "draft"])(
      "returns 'Project Not Found' for %s",
      async (slug) => {
        await expect(generateMetadata(params(slug))).resolves.toEqual({
          title: "Project Not Found",
        });
      }
    );
  });

  describe("page", () => {
    it("renders the title, description and paragraphs of the long description", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));

      expect(
        screen.getByRole("heading", { level: 1, name: "Weather Now" })
      ).toBeInTheDocument();
      expect(
        screen.getAllByText("Hyper-local forecasts.").length
      ).toBeGreaterThan(0);
      expect(screen.getByText("Paragraph one.")).toBeInTheDocument();
      expect(screen.getByText("Paragraph two.")).toBeInTheDocument();
    });

    it("shows no date", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));

      expect(screen.getByText("Technologies")).toBeInTheDocument();
      expect(screen.queryByText("Date")).not.toBeInTheDocument();
      expect(
        screen.queryByText(/2025/, { ignore: "script" })
      ).not.toBeInTheDocument();
    });

    it("links to the privacy policy of an app that has one", async () => {
      await testDb.reset();
      await seedProjects(testDb.db, [
        buildProject({ slug: "klame", liveUrl: null, githubUrl: null }),
      ]);
      try {
        await renderServerComponent(ProjectDetailPage(params("klame")));
        expect(
          screen.getByRole("link", { name: "Privacy policy" })
        ).toHaveAttribute("href", "/projects/klame/privacy");
      } finally {
        await testDb.reset();
        await seedProjects(testDb.db, PROJECTS);
      }
    });

    it("shows no privacy link for a project without a policy", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));

      expect(
        screen.queryByRole("link", { name: "Privacy policy" })
      ).not.toBeInTheDocument();
    });

    it("links to the live demo and source code", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));

      for (const link of screen.getAllByRole("link", {
        name: "View live demo of Weather Now",
      })) {
        expect(link).toHaveAttribute("href", "https://weather.example.com");
        expect(link).toHaveAttribute("target", "_blank");
      }
      for (const link of screen.getAllByRole("link", {
        name: "View source code of Weather Now on GitHub",
      })) {
        expect(link).toHaveAttribute("href", "https://github.com/test/weather");
      }
    });

    it("hides demo/source links when the project has none", async () => {
      await renderServerComponent(ProjectDetailPage(params("no-links")));
      expect(
        screen.queryByRole("link", { name: /View live demo/ })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /View source code/ })
      ).not.toBeInTheDocument();
    });

    it("lists highlights and the full tech stack", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));
      expect(screen.getByText("Lighthouse 100")).toBeInTheDocument();
      expect(screen.getByText("Offline mode")).toBeInTheDocument();
      for (const tech of ["Next.js", "SWR", "Mapbox", "Vercel"]) {
        expect(screen.getAllByText(tech).length).toBeGreaterThan(0);
      }
    });

    it("lazily loads the media gallery with every screenshot", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));
      expect(
        await screen.findByRole("img", { name: "Weather Now screenshot 1" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("img", { name: "Weather Now screenshot 2" })
      ).toBeInTheDocument();
    });

    it("links to the previous and next visible projects", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));

      const prev = document.getElementById("project-prev");
      const next = document.getElementById("project-next");
      expect(prev).toHaveAttribute("href", "/projects/first");
      expect(
        within(prev as HTMLElement).getByText("First Project")
      ).toBeInTheDocument();
      expect(next).toHaveAttribute("href", "/projects/no-links");
    });

    it("has no 'previous' link on the first project", async () => {
      await renderServerComponent(ProjectDetailPage(params("first")));
      expect(document.getElementById("project-prev")).toBeNull();
      expect(document.getElementById("project-next")).toHaveAttribute(
        "href",
        "/projects/weather"
      );
    });

    it("has no 'next' link on the last project and never links to drafts", async () => {
      await renderServerComponent(ProjectDetailPage(params("no-links")));
      expect(document.getElementById("project-next")).toBeNull();
      expect(screen.queryByText("Draft")).not.toBeInTheDocument();
    });

    it("embeds a 3-level BreadcrumbList", async () => {
      await renderServerComponent(ProjectDetailPage(params("weather")));
      const breadcrumb = Array.from(
        document.querySelectorAll('script[type="application/ld+json"]')
      )
        .map((s) => JSON.parse(s.textContent ?? "{}"))
        .find((b) => b["@type"] === "BreadcrumbList");
      expect(
        breadcrumb?.itemListElement.map((i: { name: string }) => i.name)
      ).toEqual(["Home", "Projects", "Weather Now"]);
    });

    it("treats a native iOS app as a phone app", async () => {
      await testDb.reset();
      await seedProjects(testDb.db, [
        buildProject({
          slug: "swift-app",
          category: "other",
          techStack: ["Swift", "SwiftUI"],
          title: "Swift App",
          thumbnail: "https://cdn.jsdelivr.net/swift-cover.png",
        }),
      ]);
      try {
        await renderServerComponent(ProjectDetailPage(params("swift-app")));
        expect(screen.getByText("Mobile app")).toBeInTheDocument();
        expect(screen.queryByText("Other")).not.toBeInTheDocument();
        expect(document.querySelector(".shot-img")).toHaveClass(
          "aspect-[9/16]"
        );
        // The width the landscape cover is drawn at, not the frame's 288px.
        expect(
          screen.getByRole("img", { name: "Main screenshot for Swift App" })
        ).toHaveAttribute("sizes", "820px");
        const app = Array.from(
          document.querySelectorAll('script[type="application/ld+json"]')
        )
          .map((s) => JSON.parse(s.textContent ?? "{}"))
          .find((b) => b.applicationCategory);
        expect(app).toMatchObject({
          applicationCategory: "MobileApplication",
          operatingSystem: "iOS",
        });
      } finally {
        await testDb.reset();
        await seedProjects(testDb.db, PROJECTS);
      }
    });

    it.each(["missing", "draft"])("404s for %s", async (slug) => {
      await expect(ProjectDetailPage(params(slug))).rejects.toSatisfy(
        isNotFoundError
      );
    });
  });
});
