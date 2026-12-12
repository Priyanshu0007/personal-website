import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import OffTheClock, { wheelTurn } from "@/components/landing/OffTheClock";
import { renderWithUser } from "@/tests/helpers/render";
import landing from "@/data/landing.json";
import type { LandingData } from "@/types";

const scene = vi.hoisted(() => ({
  firstFrame: Promise.resolve(),
  resize: vi.fn(),
  setVisible: vi.fn(),
  setPointer: vi.fn(),
  setHover: vi.fn(),
  setPalette: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
}));
const createHobbyScene = vi.hoisted(() => vi.fn(async () => scene));

vi.mock("@/lib/gpu/hobbyScene", () => ({ createHobbyScene }));

const data = (landing as LandingData).offTheClock;

/** An IntersectionObserver that reports the target on screen at once. */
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

const reducedMotion = () =>
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query.includes("reduce"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );

const withGpu = () =>
  Object.defineProperty(navigator, "gpu", {
    value: { requestAdapter: vi.fn(async () => ({})) },
    configurable: true,
  });

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", OnScreen);
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "gpu");
});

describe("<OffTheClock />", () => {
  it("lists every hobby with its number, over a window of CSS art", () => {
    const { container } = render(<OffTheClock data={data} />);
    const section = within(container.querySelector("#off-the-clock")!);
    expect(
      section.getByRole("heading", { level: 2, name: data.heading })
    ).toBeInTheDocument();
    data.hobbies.forEach((hobby, i) => {
      expect(
        section.getByRole("heading", { level: 3, name: hobby.title })
      ).toBeInTheDocument();
      expect(section.getByText(hobby.description)).toBeInTheDocument();
      expect(
        section.getByText(String(i + 1).padStart(2, "0"))
      ).toBeInTheDocument();
    });
    const windows = container.querySelectorAll(".hobby-window");
    expect([...windows].map((el) => el.getAttribute("data-hobby"))).toEqual(
      data.hobbies.map((hobby) => hobby.icon)
    );
    const canvases = container.querySelectorAll("canvas");
    expect(canvases).toHaveLength(data.hobbies.length);
    canvases.forEach((canvas) =>
      expect(canvas.closest(".hobby-window")).not.toBeNull()
    );
    expect(canvases[0]).toHaveAttribute("aria-hidden", "true");
  });

  it("puts the cards on the wheel, first card at the top", () => {
    const { container } = render(<OffTheClock data={data} />);
    const section = container.querySelector("#off-the-clock")!;
    expect(section).toHaveAttribute("data-wheel");
    expect(section).toHaveStyle({ "--count": String(data.hobbies.length) });
    expect(container.querySelector(".hobby-stage")).toHaveAttribute(
      "data-active",
      "0"
    );
    container.querySelectorAll(".hobby-card").forEach((card, i) => {
      expect(card).toHaveStyle({ "--hobby-i": String(i) });
    });
    expect(container.querySelector(".hobby-ring")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("lays the cards out as a plain grid under reduced motion", async () => {
    reducedMotion();
    const { container } = render(<OffTheClock data={data} />);
    await settle();
    expect(container.querySelector("#off-the-clock")).not.toHaveAttribute(
      "data-wheel"
    );
  });

  it("keeps the CSS art without WebGPU", async () => {
    const { container } = render(<OffTheClock data={data} />);
    await settle();
    expect(createHobbyScene).not.toHaveBeenCalled();
    expect(container.querySelector(".hobby-board")).not.toHaveAttribute(
      "data-live"
    );
  });

  it("starts the scene on screen, hands it the windows and cleans up", async () => {
    withGpu();
    const { container, unmount } = render(<OffTheClock data={data} />);
    await settle();

    const canvases = [...container.querySelectorAll("canvas")];
    expect(createHobbyScene).toHaveBeenCalledWith(
      canvases,
      expect.objectContaining({
        palette: expect.any(Object),
        still: false,
        radius: 18,
      })
    );
    expect(scene.resize).toHaveBeenCalledWith(expect.any(Number));
    data.hobbies.forEach((_, i) =>
      expect(scene.setVisible).toHaveBeenCalledWith(i, true)
    );
    expect(scene.start).toHaveBeenCalled();
    expect(container.querySelector(".hobby-board")).toHaveAttribute(
      "data-live"
    );

    unmount();
    expect(scene.destroy).toHaveBeenCalled();
  });

  it("wakes the hovered window up", async () => {
    withGpu();
    const { user, container } = renderWithUser(<OffTheClock data={data} />);
    await settle();
    const second = data.hobbies[1]!;
    await user.hover(screen.getByText(second.description));
    expect(scene.setHover).toHaveBeenLastCalledWith(1);
    await user.unhover(container.querySelector(".hobby-board")!);
    expect(scene.setHover).toHaveBeenLastCalledWith(-1);
  });

  it("draws one still frame under reduced motion", async () => {
    withGpu();
    reducedMotion();
    render(<OffTheClock data={data} />);
    await settle();
    expect(createHobbyScene).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({ still: true })
    );
  });

  it("stays on the CSS art when the scene can't start", async () => {
    withGpu();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    createHobbyScene.mockRejectedValueOnce(new Error("no adapter"));
    const { container } = render(<OffTheClock data={data} />);
    await settle();
    expect(warn).toHaveBeenCalled();
    expect(container.querySelector(".hobby-board")).not.toHaveAttribute(
      "data-live"
    );
  });
});

describe("wheelTurn", () => {
  it("runs from the first card to the last over the pinned scroll", () => {
    expect(wheelTurn(0, 4)).toBe(0);
    expect(wheelTurn(1, 4)).toBe(3);
    expect(wheelTurn(-0.2, 4)).toBe(0);
    expect(wheelTurn(1.4, 4)).toBe(3);
  });

  it("lets every card settle upright before the next one turns in", () => {
    // Each third of the scroll belongs to one step; its ends hold still.
    expect(wheelTurn(0.02, 4)).toBe(0);
    expect(wheelTurn(1 / 3, 4)).toBeCloseTo(1);
    expect(wheelTurn(1 / 3 + 0.02, 4)).toBeCloseTo(1);
    expect(wheelTurn(0.5, 4)).toBeCloseTo(1.5);
  });

  it("only moves forward as you scroll down", () => {
    let last = -1;
    for (let p = 0; p <= 1; p += 0.01) {
      const turn = wheelTurn(p, 4);
      expect(turn).toBeGreaterThanOrEqual(last);
      last = turn;
    }
  });

  it("stays put with a single card", () => {
    expect(wheelTurn(0.7, 1)).toBe(0);
  });
});
