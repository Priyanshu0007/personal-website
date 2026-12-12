import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import ProjectShowcase from "@/components/projects/ProjectShowcase";
import ProjectCard from "@/components/ui/ProjectCard";
import { buildProject } from "@/tests/fixtures/projects";
import { renderWithUser } from "@/tests/helpers/render";
import { mockRouter } from "@/tests/mocks/next-navigation";
import { trackUserAction } from "@/tests/mocks/analytics";
import { AnalyticsEvents } from "@/lib/analytics";
import type { Project } from "@/types";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const scene = vi.hoisted(() => ({
  ready: Promise.resolve(),
  setCards: vi.fn(),
  setCardVisible: vi.fn(),
  setCardPointer: vi.fn(),
  setWallVisible: vi.fn(),
  setWallPointer: vi.fn(),
  dragWall: vi.fn(),
  releaseWall: vi.fn(),
  setScrollVelocity: vi.fn(),
  setPaused: vi.fn(),
  setScrolling: vi.fn(),
  tileAt: vi.fn(() => -1),
  setPalette: vi.fn(),
  resize: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
}));
const createProjectScene = vi.hoisted(() => vi.fn(async () => scene));
const hasWebGPU = vi.hoisted(() => vi.fn(async () => true));

vi.mock("@/lib/gpu/projectScene", () => ({ createProjectScene }));
vi.mock("@/lib/gpu/support", () => ({ hasWebGPU }));

class OnScreen {
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

const projects: Project[] = [
  buildProject({
    id: 1,
    slug: "orbit",
    title: "Orbit",
    thumbnail: "https://cdn.jsdelivr.net/orbit.png",
  }),
  buildProject({ id: 2, slug: "kanban", title: "Kanban", thumbnail: "" }),
];

function Page({ shown = projects }: { shown?: Project[] }) {
  return (
    <ProjectShowcase all={projects} cardsKey={shown.map((p) => p.id).join()}>
      <ul>
        {shown.map((project, i) => (
          <li key={project.id}>
            <ProjectCard project={project} layer={i} />
          </li>
        ))}
      </ul>
    </ProjectShowcase>
  );
}

const host = () => document.querySelector<HTMLElement>(".wall")!.parentElement!;

afterEach(() => {
  Reflect.deleteProperty(navigator, "gpu");
});

describe("<ProjectShowcase />", () => {
  it("renders the wall above the cards, its art hidden from assistive tech", () => {
    render(<Page />);
    const wall = screen.getByRole("region", {
      name: "Every project, on one wall",
    });
    expect(wall.querySelector(".wall-art")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    expect(
      screen.getByRole("link", { name: "View project: Orbit" })
    ).toBeInTheDocument();
  });

  it("shows a looping still wall: every shot twice per row, names for missing ones", () => {
    render(<Page />);
    const rows = document.querySelectorAll(".wall-row");
    expect(rows).toHaveLength(2);
    // Two projects repeat to at least eight tiles, then the copy loops it.
    expect(rows[0]!.querySelectorAll(".wall-tile")).toHaveLength(16);
    expect(rows[0]!.querySelector(".wall-tile img")).toHaveAttribute("alt", "");
    expect(rows[0]!.querySelector(".wall-tile-name")).toHaveTextContent(
      "Kanban"
    );
  });

  it("has no wall without projects", () => {
    render(
      <ProjectShowcase all={[]} cardsKey="">
        <p>Nothing</p>
      </ProjectShowcase>
    );
    expect(document.querySelector(".wall")).toBeNull();
    expect(screen.getByText("Nothing")).toBeInTheDocument();
  });

  it("pauses and resumes the wall", async () => {
    const { user } = renderWithUser(<Page />);
    await user.click(screen.getByRole("button", { name: "Pause the wall" }));
    expect(document.querySelector(".wall")).toHaveAttribute("data-paused");
    await user.click(screen.getByRole("button", { name: "Play the wall" }));
    expect(document.querySelector(".wall")).not.toHaveAttribute("data-paused");
  });

  it("never fetches the scene without WebGPU", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    hasWebGPU.mockResolvedValueOnce(false);
    render(<Page />);
    await vi.waitFor(() => expect(hasWebGPU).toHaveBeenCalled());
    await Promise.resolve();
    expect(createProjectScene).not.toHaveBeenCalled();
    expect(host()).not.toHaveAttribute("data-live");
  });

  it("boots one scene for the wall and hands it every card canvas", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    const { unmount } = render(<Page />);

    await vi.waitFor(() => expect(host()).toHaveAttribute("data-live"));
    const [wall, options] = createProjectScene.mock.calls[0] as unknown as [
      HTMLCanvasElement,
      { shots: { url: string | null; title: string }[]; still: boolean },
    ];
    expect(wall).toHaveClass("wall-canvas");
    expect(options.shots.map((s) => s.title)).toEqual(["Orbit", "Kanban"]);
    // Remote screenshots go through the same-origin image optimizer.
    expect(options.shots[0]!.url).toMatch(/^\/_next\/image\?url=/);
    expect(options.shots[1]!.url).toBeNull();
    expect(options.still).toBe(false);

    const cards = scene.setCards.mock.calls[0]![0] as {
      layer: number;
      revealed: boolean;
    }[];
    expect(cards.map((c) => c.layer)).toEqual([0, 1]);
    // Cards present when the scene arrives keep their picture.
    expect(cards.every((c) => c.revealed)).toBe(true);
    expect(scene.start).toHaveBeenCalled();

    unmount();
    expect(scene.destroy).toHaveBeenCalled();
  });

  it("develops only the cards a filter change brings in", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    const { rerender } = render(<Page shown={projects.slice(0, 1)} />);
    await vi.waitFor(() => expect(host()).toHaveAttribute("data-live"));
    scene.setCards.mockClear();

    rerender(<Page shown={projects} />);
    await vi.waitFor(() => expect(scene.setCards).toHaveBeenCalled());
    const cards = scene.setCards.mock.calls.at(-1)![0] as {
      revealed: boolean;
    }[];
    expect(cards).toHaveLength(2);
    // The scene keeps the card it already has; the new one develops.
    expect(cards.every((c) => !c.revealed)).toBe(true);
  });

  it("opens the project on the wall tile a click lands on", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    scene.tileAt.mockReturnValue(1);
    const { user } = renderWithUser(<Page />);
    await vi.waitFor(() => expect(host()).toHaveAttribute("data-live"));

    const wall = document.querySelector<HTMLCanvasElement>(".wall-canvas")!;
    await user.pointer({ keys: "[MouseLeft]", target: wall });

    expect(mockRouter.push).toHaveBeenCalledWith("/projects/kanban");
    expect(trackUserAction).toHaveBeenCalledWith(AnalyticsEvents.PROJECT_VIEW, {
      project_slug: "kanban",
      project_name: "Kanban",
    });
  });

  it("does nothing when a click lands between tiles", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    scene.tileAt.mockReturnValue(-1);
    const { user } = renderWithUser(<Page />);
    await vi.waitFor(() => expect(host()).toHaveAttribute("data-live"));

    const wall = document.querySelector<HTMLCanvasElement>(".wall-canvas")!;
    await user.pointer({ keys: "[MouseLeft]", target: wall });
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});
