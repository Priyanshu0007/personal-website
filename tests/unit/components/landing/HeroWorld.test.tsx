import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import HeroWorld, {
  stageAt,
  stillMarkup,
  storyAt,
} from "@/components/landing/HeroWorld";
import { STOPS, buildStill, buildWorld } from "@/lib/gpu/worldLayout";
import {
  markIntroDone,
  resetIntroSignals,
  whenHeroReady,
  WORLD_GPU_KEY,
} from "@/lib/intro";
import { SHORT_LANDSCAPE } from "@/lib/hooks/useMediaQuery";
import { renderWithUser } from "@/tests/helpers/render";
import landing from "@/data/landing.json";
import type { LandingData } from "@/types";

const scene = vi.hoisted(() => ({
  firstFrame: Promise.resolve(),
  resize: vi.fn(),
  setStory: vi.fn(),
  setPointer: vi.fn(),
  poke: vi.fn(),
  reveal: vi.fn(),
  setPalette: vi.fn(),
  setFrameListener: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
}));
const createWorldScene = vi.hoisted(() => vi.fn(async () => scene));

const lenis = vi.hoisted(() => ({
  current: null as null | { scrollTo: ReturnType<typeof vi.fn> },
}));

vi.mock("@/lib/gpu/worldScene", () => ({ createWorldScene }));
vi.mock("@/components/layout/SmoothScroll", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/components/layout/SmoothScroll")
  >()),
  getLenis: () => lenis.current,
}));

const data = landing as LandingData;

/** A browser with WebGPU and a usable adapter. */
const stubGpu = (adapter: unknown = {}) =>
  Object.defineProperty(navigator, "gpu", {
    value: { requestAdapter: vi.fn(async () => adapter) },
    configurable: true,
  });

const renderHero = () =>
  render(
    <HeroWorld
      hero={data.hero}
      stages={data.loop.stages}
      stepsLabel={data.loop.eyebrow}
    />
  );

beforeEach(() => {
  resetIntroSignals();
  lenis.current = null;
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "gpu");
  delete document.documentElement.dataset.intro;
  delete document.documentElement.dataset.worldGpu;
  sessionStorage.clear();
});

describe("storyAt / stageAt", () => {
  it("holds on the headline, then spans every stop", () => {
    expect(storyAt(0)).toBe(0);
    expect(storyAt(0.1)).toBe(0);
    expect(storyAt(1)).toBe(STOPS - 1);
    expect(storyAt(0.5)).toBeGreaterThan(1);
    expect(storyAt(0.5)).toBeLessThan(STOPS - 1);
  });

  it("highlights no stage on the overview and one per stop after", () => {
    expect(stageAt(0)).toBe(-1);
    expect(stageAt(0.4)).toBe(-1);
    expect(stageAt(1)).toBe(0);
    expect(stageAt(2.4)).toBe(1);
    expect(stageAt(STOPS - 1)).toBe(STOPS - 2);
    expect(stageAt(99)).toBe(STOPS - 2);
  });
});

describe("<HeroWorld />", () => {
  it("renders the headline, summary and both calls to action", () => {
    renderHero();
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveAttribute("id", "hero-title");
    for (const line of data.hero.headline) expect(h1).toHaveTextContent(line);
    expect(screen.getByText(data.hero.summary)).toBeInTheDocument();
    expect(document.getElementById("hero-cta-primary")).toHaveAttribute(
      "href",
      data.hero.ctaPrimary.href
    );
    expect(document.getElementById("hero-cta-secondary")).toHaveAttribute(
      "href",
      data.hero.ctaSecondary.href
    );
  });

  it("server-renders a decorative SVG still for both screen shapes", () => {
    const { container } = renderHero();
    const view = container.querySelector(".world-view");
    expect(view).toHaveAttribute("aria-hidden", "true");
    expect(view).not.toHaveAttribute("data-live");
    expect(view?.querySelector(".world-still-wide")).toBeInTheDocument();
    expect(view?.querySelector(".world-still-narrow")).toBeInTheDocument();
    expect(view?.querySelectorAll(".world-arc").length).toBeGreaterThan(0);
  });

  it("brings the still back when the live scene can't run here", () => {
    document.documentElement.dataset.worldGpu = "";
    sessionStorage.setItem(WORLD_GPU_KEY, "1");
    renderHero();
    expect(document.documentElement.dataset.worldGpu).toBeUndefined();
    expect(sessionStorage.getItem(WORLD_GPU_KEY)).toBeNull();
  });

  it("labels every station in the still", () => {
    const { container } = renderHero();
    const labels = container.querySelectorAll(
      ".world-still-wide .world-still-label"
    );
    expect([...labels].map((l) => l.textContent)).toEqual(
      data.loop.stages.map(
        (stage, i) => `${String(i + 1).padStart(2, "0")} ${stage.title}`
      )
    );
  });

  it("explains the blue block in a legend that waits for the story", () => {
    renderHero();
    const legend = screen.getByText(data.hero.storyHint);
    expect(legend).toHaveStyle({ visibility: "hidden" });
  });

  it("lists every loop stage as a numbered step with its tools", () => {
    const { container } = renderHero();
    // The stepper stays hidden until the page scrolls past the headline,
    // so it is found by its label rather than by role.
    const nav = container.querySelector(
      `nav[aria-label="${data.loop.eyebrow}"]`
    ) as HTMLElement;
    expect(nav).toHaveStyle({ visibility: "hidden" });
    const steps = nav.querySelectorAll("button.world-step");
    expect(steps).toHaveLength(data.loop.stages.length);
    data.loop.stages.forEach((stage, i) => {
      expect(steps[i]).toHaveTextContent(
        `${String(i + 1).padStart(2, "0")}${stage.title}`
      );
      const tools = nav.querySelector(`ul[aria-label="${stage.title} tools"]`);
      expect(tools?.children).toHaveLength(Math.min(4, stage.tools.length));
      expect(within(nav).getByText(stage.body)).toBeInTheDocument();
    });
  });

  it("scrolls to a stage when its step is pressed", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo");
    const { user } = renderWithUser(
      <HeroWorld
        hero={data.hero}
        stages={data.loop.stages}
        stepsLabel={data.loop.eyebrow}
      />
    );
    await user.click(screen.getByText("02").closest("button") as HTMLElement);
    expect(scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "smooth" })
    );
  });

  it("keeps the still and releases the intro without WebGPU", async () => {
    renderHero();
    await expect(whenHeroReady()).resolves.toBeUndefined();
    expect(createWorldScene).not.toHaveBeenCalled();
  });

  it("keeps the still, without loading the scene, when WebGPU has no adapter", async () => {
    stubGpu(null);
    const { container } = renderHero();
    await act(async () => {
      await whenHeroReady();
    });
    expect(createWorldScene).not.toHaveBeenCalled();
    expect(container.querySelector(".world-view")).not.toHaveAttribute(
      "data-live"
    );
    expect(document.documentElement.dataset.worldGpu).toBeUndefined();
  });

  it("stands the buildings at once if the visitor scrolled the loader away", async () => {
    stubGpu();
    document.documentElement.dataset.intro = "play";
    renderHero();
    document.documentElement.dataset.intro = "out";
    await act(async () => {
      await whenHeroReady();
    });
    expect(scene.reveal).toHaveBeenCalledWith(true);
  });

  it("swaps in the live scene once its first frame is drawn", async () => {
    stubGpu();
    document.documentElement.dataset.intro = "play";
    const { container, unmount } = renderHero();

    await act(async () => {
      await whenHeroReady();
    });
    expect(createWorldScene).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      expect.objectContaining({ palette: expect.any(Object) })
    );
    expect(scene.setStory).toHaveBeenCalledWith(0);
    expect(container.querySelector(".world-view")).toHaveAttribute("data-live");

    // Live labels follow the camera through the scene's frame listener.
    const listener = scene.setFrameListener.mock.calls[0]?.[0] as (
      viewProj: Float32Array
    ) => void;
    const identity = new Float32Array([
      1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
    ]);
    act(() => listener(identity));
    const labels = container.querySelectorAll<HTMLElement>(".world-label");
    expect(labels).toHaveLength(data.loop.stages.length);
    expect(labels[0]?.style.transform).toMatch(/^translate3d\(/);

    // Behind the loader the buildings wait, then rise as it lifts.
    expect(scene.reveal).not.toHaveBeenCalled();
    await act(async () => {
      markIntroDone();
    });
    expect(scene.reveal).toHaveBeenCalledWith();

    unmount();
    expect(scene.destroy).toHaveBeenCalled();
  });

  it("shows the buildings standing when no intro covers the scene", async () => {
    stubGpu();
    renderHero();
    await act(async () => {
      await whenHeroReady();
    });
    // Already built before the first frame, so a client navigation back to
    // the landing never shows the scene rising in plain view.
    expect(scene.reveal).toHaveBeenCalledWith(true);
    // And the session remembers the scene works, so the next visit waits
    // for it instead of flashing the SVG still.
    expect(document.documentElement.dataset.worldGpu).toBe("");
    expect(sessionStorage.getItem(WORLD_GPU_KEY)).toBe("1");
    expect(scene.reveal.mock.invocationCallOrder[0]).toBeLessThan(
      scene.start.mock.invocationCallOrder[0] ?? Infinity
    );
  });

  it("pulses on a mouse press, but on touch only on a tap, not a swipe", async () => {
    stubGpu();
    const { container } = renderHero();
    await act(async () => {
      await whenHeroReady();
    });
    const stage = container.querySelector(".world-stage") as HTMLElement;
    const pointer = (type: string, pointerType: string) => {
      const event = new MouseEvent(type, { bubbles: true });
      Object.defineProperty(event, "pointerType", { value: pointerType });
      stage.dispatchEvent(event);
    };

    pointer("pointerdown", "touch");
    expect(scene.poke).not.toHaveBeenCalled();
    pointer("click", "touch");
    expect(scene.poke).toHaveBeenCalledTimes(1);

    pointer("pointerdown", "mouse");
    expect(scene.poke).toHaveBeenCalledTimes(2);
    pointer("click", "mouse");
    expect(scene.poke).toHaveBeenCalledTimes(2);
  });

  it("falls back to the still when the scene can't start", async () => {
    stubGpu();
    createWorldScene.mockRejectedValueOnce(new Error("no adapter"));
    const { container } = renderHero();

    await act(async () => {
      await whenHeroReady();
    });
    expect(container.querySelector(".world-view")).not.toHaveAttribute(
      "data-live"
    );
  });
});

describe("<HeroWorld /> live scene", () => {
  const bootLive = async () => {
    stubGpu();
    const result = renderHero();
    await act(async () => {
      await whenHeroReady();
    });
    const stage = result.container.querySelector<HTMLElement>(".world-stage")!;
    const view = result.container.querySelector<HTMLElement>(".world-view")!;
    // A 400×200 picture at (100, 50).
    view.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 50,
        right: 500,
        bottom: 250,
        width: 400,
        height: 200,
      }) as DOMRect;
    return { ...result, stage };
  };

  const move = (clientX: number, clientY: number, pointerType = "mouse") =>
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", { clientX, clientY, pointerType })
      );
    });

  it("follows a mouse over the stage in clip space", async () => {
    await bootLive();
    move(300, 150);
    expect(scene.setPointer).toHaveBeenLastCalledWith({ x: 0, y: 0 });
    move(100, 50);
    expect(scene.setPointer).toHaveBeenLastCalledWith({ x: -1, y: 1 });

    // Off the stage, and when the pointer leaves the page: no pointer.
    move(900, 150);
    expect(scene.setPointer).toHaveBeenLastCalledWith(null);
    move(300, 150);
    act(() => {
      document.dispatchEvent(new PointerEvent("pointerleave"));
    });
    expect(scene.setPointer).toHaveBeenLastCalledWith(null);
  });

  it("ignores a finger dragging over the stage", async () => {
    await bootLive();
    move(300, 150, "touch");
    expect(scene.setPointer).not.toHaveBeenCalled();
  });

  it("never pokes the scene through a link or button on it", async () => {
    const { stage } = await bootLive();
    const button = document.createElement("button");
    stage.append(button);
    act(() => {
      button.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" })
      );
    });
    expect(scene.poke).not.toHaveBeenCalled();
  });

  it("renders lighter on touch screens", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query === "(pointer: coarse)",
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
    await bootLive();
    expect(createWorldScene).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      expect.objectContaining({ lite: true })
    );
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

  it("pauses the scene and the still's animation off screen", async () => {
    let report: IntersectionObserverCallback = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          report = callback;
        }
        observe() {}
        disconnect() {}
      }
    );
    const { stage } = await bootLive();
    scene.stop.mockClear();
    act(() =>
      report(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver
      )
    );
    expect(stage).toHaveAttribute("data-idle");
    expect(scene.stop).toHaveBeenCalledOnce();

    act(() =>
      report(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver
      )
    );
    expect(stage).not.toHaveAttribute("data-idle");
  });

  it("throws away a scene that arrives after the hero is gone", async () => {
    stubGpu();
    let finish!: (value: typeof scene) => void;
    createWorldScene.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve))
    );
    const { unmount } = renderHero();
    await vi.waitFor(() => expect(createWorldScene).toHaveBeenCalled());
    unmount();
    await act(async () => finish(scene));
    expect(scene.destroy).toHaveBeenCalledOnce();
    expect(scene.start).not.toHaveBeenCalled();
  });

  it("scrolls with Lenis when smooth scrolling is on", async () => {
    lenis.current = { scrollTo: vi.fn() };
    const scrollTo = vi.spyOn(window, "scrollTo");
    const { user } = renderWithUser(
      <HeroWorld
        hero={data.hero}
        stages={data.loop.stages}
        stepsLabel={data.loop.eyebrow}
      />
    );
    await user.click(
      screen.getByRole("button", { name: data.hero.scrollHint })
    );
    expect(lenis.current.scrollTo).toHaveBeenCalledWith(expect.any(Number));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("sends later steps further down the pinned stretch", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo");
    const { user, container } = renderWithUser(
      <HeroWorld
        hero={data.hero}
        stages={data.loop.stages}
        stepsLabel={data.loop.eyebrow}
      />
    );
    const section = container.querySelector("section")!;
    Object.defineProperty(section, "offsetHeight", { value: 5000 });
    vi.stubGlobal("innerHeight", 1000);
    // The steps stay hidden until the camera arrives, so query them directly.
    const steps = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".world-step")
    );
    expect(steps).toHaveLength(data.loop.stages.length);
    const tops: number[] = [];
    for (const step of steps) {
      await user.click(step);
      tops.push((scrollTo.mock.calls.at(-1)![0] as ScrollToOptions).top ?? NaN);
    }
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect(new Set(tops).size).toBe(steps.length);
    expect(tops.at(-1)).toBeLessThanOrEqual(4000);
  });
});

describe("<HeroWorld /> on phones", () => {
  const landscapePhone = () =>
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query === SHORT_LANDSCAPE,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );

  it("opens the stepper on the first stage, never on an empty panel", () => {
    const { container } = renderHero();
    const steps = container.querySelectorAll(".world-steps ol > li");
    expect(steps[0]).toHaveAttribute("data-current");
    expect(steps[1]).not.toHaveAttribute("data-current");
    // It is only a preview: the camera hasn't reached the stage yet.
    expect(container.querySelector("[aria-current='step']")).toBeNull();
  });

  it("unpins a phone held sideways and lays every stage out", () => {
    landscapePhone();
    const { container } = renderHero();
    expect(container.querySelector("#hero")).toHaveAttribute("data-static");
    expect(
      container.querySelectorAll(".world-steps li[data-current]")
    ).toHaveLength(data.loop.stages.length);
    expect(
      screen.queryByRole("button", { name: data.hero.scrollHint })
    ).not.toBeInTheDocument();
  });

  it("doesn't scroll to a step that is already on the page", async () => {
    landscapePhone();
    const scrollTo = vi.spyOn(window, "scrollTo");
    const { user, container } = renderWithUser(
      <HeroWorld
        hero={data.hero}
        stages={data.loop.stages}
        stepsLabel={data.loop.eyebrow}
      />
    );
    await user.click(container.querySelectorAll(".world-step")[1]!);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("stillMarkup", () => {
  const still = buildStill(buildWorld(), 1600, 900);

  it("draws every face and the station labels as markup", () => {
    const markup = stillMarkup(still, "wide", ["Plan", "Build", "Ship", "Go"]);
    expect(markup.match(/<polygon /g)).toHaveLength(
      still.faces.length + still.shadows.length
    );
    expect(markup).toContain('filter="url(#wide-blur)"');
    expect(markup).toContain(">01 Plan</text>");
  });

  it("escapes station titles", () => {
    const markup = stillMarkup(still, "wide", ["R&D <beta>"]);
    expect(markup).toContain(">01 R&amp;D &lt;beta&gt;</text>");
  });
});
