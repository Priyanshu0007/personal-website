import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import HeroWorld, { stageAt, storyAt } from "@/components/landing/HeroWorld";
import { STOPS } from "@/lib/gpu/worldLayout";
import { markIntroDone, resetIntroSignals, whenHeroReady } from "@/lib/intro";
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
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
}));
const createWorldScene = vi.hoisted(() => vi.fn(async () => scene));

vi.mock("@/lib/gpu/worldScene", () => ({ createWorldScene }));

const data = landing as LandingData;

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
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "gpu");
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
    expect(view?.querySelectorAll(".world-beam").length).toBeGreaterThan(0);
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

  it("swaps in the live scene once its first frame is drawn", async () => {
    Object.defineProperty(navigator, "gpu", {
      value: {},
      configurable: true,
    });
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

    await act(async () => {
      markIntroDone();
    });
    expect(scene.reveal).toHaveBeenCalled();

    unmount();
    expect(scene.destroy).toHaveBeenCalled();
  });

  it("falls back to the still when the scene can't start", async () => {
    Object.defineProperty(navigator, "gpu", {
      value: {},
      configurable: true,
    });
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
