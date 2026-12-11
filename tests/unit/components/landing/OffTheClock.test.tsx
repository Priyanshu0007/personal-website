import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import OffTheClock from "@/components/landing/OffTheClock";
import { renderWithUser } from "@/tests/helpers/render";
import landing from "@/data/landing.json";
import type { LandingData } from "@/types";

const scene = vi.hoisted(() => ({
  firstFrame: Promise.resolve(),
  resize: vi.fn(),
  setRects: vi.fn(),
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

const withGpu = () =>
  Object.defineProperty(navigator, "gpu", { value: {}, configurable: true });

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
    expect(container.querySelector("canvas")).toHaveAttribute(
      "aria-hidden",
      "true"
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

    expect(createHobbyScene).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      expect.objectContaining({
        palette: expect.any(Object),
        still: false,
        radius: 18,
      })
    );
    expect(scene.setRects).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ width: 0 })])
    );
    expect(scene.setRects.mock.calls.at(-1)?.[0]).toHaveLength(
      data.hobbies.length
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
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("reduce"),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
    render(<OffTheClock data={data} />);
    await settle();
    expect(createHobbyScene).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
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
