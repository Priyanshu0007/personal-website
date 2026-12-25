/**
 * Unit tests for the landing page's smaller section components.
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ScrollRevealText from "@/components/landing/ScrollRevealText";
import QuestionsPanel from "@/components/landing/QuestionsPanel";
import WorkCard, { ideaOf } from "@/components/landing/WorkCard";
import WritingRow from "@/components/landing/WritingRow";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { renderWithUser } from "@/tests/helpers/render";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";
import landing from "@/data/landing.json";
import type { LandingData } from "@/types";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const data = landing as LandingData;

describe("<ScrollRevealText />", () => {
  it("gives screen readers the sentence once and animates a hidden copy", () => {
    const { container } = render(
      <ScrollRevealText text="ship it fast" className="lead" />
    );
    expect(screen.getByText("ship it fast")).toHaveClass("sr-only");
    const words = container.querySelectorAll("[aria-hidden='true'] > span");
    expect(words).toHaveLength(3);
    expect(container.firstElementChild).toHaveClass("lead");
  });

  it("is plain text under reduced motion", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("reduce"),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
    const { container } = render(
      <ScrollRevealText text="ship it fast" className="lead" />
    );
    const paragraph = screen.getByText("ship it fast");
    expect(paragraph).not.toHaveClass("sr-only");
    expect(paragraph).toHaveClass("lead");
    expect(container.querySelector("[aria-hidden='true']")).toBeNull();
  });
});

describe("<QuestionsPanel />", () => {
  it("shows both halves of the heading and every question", () => {
    render(<QuestionsPanel data={data.questions} photoUrl="/me.png" />);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: data.questions.headingLead,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(data.questions.headingTail)).toBeInTheDocument();
    const list = screen.getByRole("list", { name: data.questions.headingLead });
    expect(within(list).getAllByRole("listitem")).toHaveLength(
      data.questions.items.length
    );
  });

  it("uses the portrait only as a decorative backdrop", () => {
    const { container } = render(
      <QuestionsPanel data={data.questions} photoUrl="/me.png" />
    );
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });

  it("asks for a small photo: it only ever shows under a heavy blur", () => {
    const { container } = render(
      <QuestionsPanel data={data.questions} photoUrl="/me.png" />
    );
    expect(container.querySelector("img")).toHaveAttribute("sizes", "128px");
  });

  it("skips the backdrop when there is no photo", () => {
    const { container } = render(
      <QuestionsPanel data={data.questions} photoUrl="" />
    );
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("<WorkCard />", () => {
  const project = buildProject({
    slug: "kanban",
    title: "Kanban",
    description: "A Kanban board built with React.",
    longDescription:
      "Kanban keeps a team's work on one board that syncs live. It uses React.",
    category: "next-js",
    techStack: ["React", "Redux", "Node", "Postgres", "Docker"],
    liveUrl: "https://example.com",
  });

  it("leads with the idea, then the first three technologies", () => {
    render(<WorkCard project={project} index={1} total={3} />);
    expect(screen.getByText("02 / 03")).toBeInTheDocument();
    expect(screen.getByText("Web app")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Kanban" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Kanban keeps a team's work on one board that syncs live."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/It uses React/)).toBeNull();
    expect(screen.getByText(/React · Redux · Node/)).toBeInTheDocument();
    expect(screen.queryByText(/Postgres/)).toBeNull();
    expect(screen.getByAltText("Screenshot of Kanban")).toBeInTheDocument();
  });

  it("links to the case study and tracks PROJECT_VIEW", async () => {
    const { user } = renderWithUser(
      <WorkCard project={project} index={0} total={1} />
    );
    const title = document.getElementById("project-card-kanban") as HTMLElement;
    expect(title).toHaveAttribute("href", "/projects/kanban");
    await user.click(
      screen.getByRole("link", { name: "Read the case study: Kanban" })
    );
    expect(trackUserAction).toHaveBeenCalledWith(AnalyticsEvents.PROJECT_VIEW, {
      project_slug: "kanban",
      project_name: "Kanban",
    });
  });

  it("opens the live site safely and tracks PROJECT_DEMO_CLICK", async () => {
    const { user } = renderWithUser(
      <WorkCard project={project} index={0} total={1} />
    );
    const live = screen.getByRole("link", { name: /Live site/ });
    expect(live).toHaveAttribute("target", "_blank");
    expect(live).toHaveAttribute("rel", "noopener noreferrer");
    await user.click(live);
    expect(trackUserAction).toHaveBeenCalledWith(
      AnalyticsEvents.PROJECT_DEMO_CLICK,
      { project_slug: "kanban" }
    );
  });

  it("omits the live link when there is none", () => {
    render(
      <WorkCard project={{ ...project, liveUrl: null }} index={0} total={1} />
    );
    expect(screen.queryByRole("link", { name: /Live site/ })).toBeNull();
  });
});

describe("ideaOf", () => {
  it("takes the first sentence of the long description", () => {
    expect(
      ideaOf({
        description: "short",
        longDescription: "Tijori is a card vault. It encrypts.",
      })
    ).toBe("Tijori is a card vault.");
  });

  it("falls back to the short description", () => {
    expect(ideaOf({ description: "short", longDescription: "  " })).toBe(
      "short"
    );
  });
});

describe("<WritingRow />", () => {
  const blog = buildBlog({
    title: "Hooks in depth",
    platform: "Medium",
    url: "https://medium.com/x",
    date: "2024-03-15",
  });

  const renderRow = () =>
    renderWithUser(
      <ul>
        <WritingRow blog={blog} index={2} />
      </ul>
    );

  it("numbers the row and shows platform and month", () => {
    renderRow();
    expect(screen.getByText("03")).toBeInTheDocument();
    expect(screen.getByText("Medium · Mar 2024")).toBeInTheDocument();
  });

  it("opens the article safely and tracks BLOG_VIEW", async () => {
    const { user } = renderRow();
    const link = screen.getByRole("link", {
      name: "Read article: Hooks in depth on Medium",
    });
    expect(link).toHaveAttribute("href", "https://medium.com/x");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await user.click(link);
    expect(trackUserAction).toHaveBeenCalledWith(AnalyticsEvents.BLOG_VIEW, {
      blog_title: "Hooks in depth",
      platform: "Medium",
    });
  });

  it("shows an unparseable date as written", () => {
    renderWithUser(
      <ul>
        <WritingRow blog={{ ...blog, date: "someday" }} index={0} />
      </ul>
    );
    expect(screen.getByText("Medium · someday")).toBeInTheDocument();
  });
});
