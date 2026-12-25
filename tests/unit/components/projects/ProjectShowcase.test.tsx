import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useContext, useEffect } from "react";
import ProjectShowcase from "@/components/projects/ProjectShowcase";
import { CardsKeyContext } from "@/components/projects/ProjectGrid";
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

/** The cards, reported to the showcase the way `ProjectGrid` does. */
function Cards({ shown }: { shown: Project[] }) {
  const setCardsKey = useContext(CardsKeyContext);
  const key = shown.map((p) => p.id).join();
  useEffect(() => setCardsKey(key), [key, setCardsKey]);
  return (
    <ul>
      {shown.map((project, i) => (
        <li key={project.id}>
          <ProjectCard project={project} layer={i} />
        </li>
      ))}
    </ul>
  );
}

function Page({ shown = projects }: { shown?: Project[] }) {
  return (
    <ProjectShowcase all={projects}>
      <Cards shown={shown} />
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
      <ProjectShowcase all={[]}>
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

  describe("with the live scene", () => {
    const wall = () =>
      document.querySelector<HTMLCanvasElement>(".wall-canvas")!;

    /** A pointer event with a chosen timestamp (the fling reads it). */
    const pointer = (
      target: Element,
      type: string,
      init: PointerEventInit & { timeStamp?: number } = {}
    ) => {
      const { timeStamp = 0, ...rest } = init;
      const event = new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        ...rest,
      });
      Object.defineProperty(event, "timeStamp", { value: timeStamp });
      act(() => {
        target.dispatchEvent(event);
      });
    };

    const bootLive = async (ui = <Page />) => {
      vi.stubGlobal("IntersectionObserver", OnScreen);
      const result = render(ui);
      await vi.waitFor(() => expect(host()).toHaveAttribute("data-live"));
      return result;
    };

    it("drags the wall and flings it on a quick release", async () => {
      await bootLive();
      pointer(wall(), "pointerdown", { clientX: 100, clientY: 50 });
      // Under the click slop: still a click, nothing moves yet.
      pointer(wall(), "pointermove", { clientX: 103, clientY: 50 });
      expect(scene.dragWall).not.toHaveBeenCalled();
      expect(wall()).not.toHaveAttribute("data-grabbing");

      pointer(wall(), "pointermove", {
        clientX: 140,
        clientY: 52,
        timeStamp: 16,
      });
      expect(wall()).toHaveAttribute("data-grabbing");
      expect(scene.dragWall).toHaveBeenLastCalledWith(40);

      pointer(wall(), "pointerup", { clientX: 140, timeStamp: 40 });
      expect(wall()).not.toHaveAttribute("data-grabbing");
      const [velocity] = scene.releaseWall.mock.calls.at(-1)!;
      expect(velocity).toBeGreaterThan(0);
      // A drag is never a click.
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it("lets the wall coast to a stop after a pause before letting go", async () => {
      await bootLive();
      pointer(wall(), "pointerdown", { clientX: 100 });
      pointer(wall(), "pointermove", { clientX: 60, timeStamp: 16 });
      pointer(wall(), "pointerup", { clientX: 60, timeStamp: 500 });
      expect(scene.releaseWall).toHaveBeenLastCalledWith(0);
    });

    it("ignores a right-button press and another pointer's moves", async () => {
      scene.tileAt.mockReturnValue(0);
      await bootLive();
      pointer(wall(), "pointerdown", { clientX: 100, button: 2 });
      pointer(wall(), "pointerup", { clientX: 100 });
      expect(mockRouter.push).not.toHaveBeenCalled();

      pointer(wall(), "pointerdown", { clientX: 100, pointerType: "touch" });
      pointer(wall(), "pointermove", {
        clientX: 300,
        pointerId: 2,
        pointerType: "touch",
      });
      expect(scene.dragWall).not.toHaveBeenCalled();
    });

    it("cancels a press without opening anything", async () => {
      scene.tileAt.mockReturnValue(0);
      await bootLive();
      pointer(wall(), "pointerdown", { clientX: 100 });
      pointer(wall(), "pointercancel", { clientX: 100 });
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it("marks the wall while a mouse is over a tile", async () => {
      await bootLive();
      scene.tileAt.mockReturnValue(0);
      pointer(wall(), "pointermove", { clientX: 10, clientY: 10 });
      expect(scene.setWallPointer).toHaveBeenLastCalledWith(
        expect.objectContaining({ x: expect.any(Number) })
      );
      expect(wall()).toHaveAttribute("data-over-tile");

      scene.tileAt.mockReturnValue(-1);
      pointer(wall(), "pointermove", { clientX: 12, clientY: 10 });
      expect(wall()).not.toHaveAttribute("data-over-tile");

      scene.tileAt.mockReturnValue(0);
      pointer(wall(), "pointermove", { clientX: 10, clientY: 10 });
      pointer(wall(), "pointerleave");
      expect(scene.setWallPointer).toHaveBeenLastCalledWith(null);
      expect(wall()).not.toHaveAttribute("data-over-tile");
    });

    it("moves a card's lens with the mouse, never with touch", async () => {
      await bootLive();
      const [card] = document.querySelectorAll("canvas.shot-canvas");
      pointer(card!, "pointermove");
      expect(scene.setCardPointer).toHaveBeenLastCalledWith(card, {
        x: expect.any(Number),
        y: expect.any(Number),
      });

      scene.setCardPointer.mockClear();
      pointer(card!, "pointermove", { pointerType: "touch" });
      expect(scene.setCardPointer).not.toHaveBeenCalled();

      pointer(
        screen.getByRole("link", { name: "View project: Orbit" }),
        "pointermove"
      );
      expect(scene.setCardPointer).toHaveBeenLastCalledWith(null);

      scene.setCardPointer.mockClear();
      pointer(host(), "pointerleave");
      expect(scene.setCardPointer).toHaveBeenCalledWith(null);
    });

    it("hands the pause button to the scene", async () => {
      await bootLive();
      expect(scene.setPaused).toHaveBeenLastCalledWith(false);
      await act(async () => {
        screen.getByRole("button", { name: "Pause the wall" }).click();
      });
      expect(scene.setPaused).toHaveBeenLastCalledWith(true);
    });

    it("stops in a hidden tab and repaints on a theme change", async () => {
      await bootLive();
      const state = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden");
      scene.stop.mockClear();
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(scene.stop).toHaveBeenCalledOnce();
      state.mockRestore();

      document.documentElement.classList.add("dark");
      await vi.waitFor(() => expect(scene.setPalette).toHaveBeenCalled());
    });

    it("keeps the CSS wall when the scene fails to build", async () => {
      vi.stubGlobal("IntersectionObserver", OnScreen);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      createProjectScene.mockRejectedValueOnce(new Error("device lost"));
      render(<Page />);
      await vi.waitFor(() =>
        expect(warn).toHaveBeenCalledWith(
          "[projects] WebGPU scene unavailable:",
          expect.any(Error)
        )
      );
      expect(host()).not.toHaveAttribute("data-live");
      expect(scene.setCards).not.toHaveBeenCalled();
    });

    it("throws away a scene that arrives after the page is gone", async () => {
      vi.stubGlobal("IntersectionObserver", OnScreen);
      let finish!: (value: typeof scene) => void;
      createProjectScene.mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve))
      );
      const { unmount } = render(<Page />);
      await vi.waitFor(() => expect(createProjectScene).toHaveBeenCalled());
      unmount();
      await act(async () => finish(scene));
      expect(scene.destroy).toHaveBeenCalledOnce();
      expect(scene.setCards).not.toHaveBeenCalled();
    });
  });
});
