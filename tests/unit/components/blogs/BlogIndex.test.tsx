import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import BlogIndex from "@/components/blogs/BlogIndex";
import { AnalyticsEvents } from "@/lib/analytics";
import { coverSeed, coverTones } from "@/lib/gpu/blogCovers";
import { hexToRgb } from "@/lib/gpu/palette";
import { trackUserAction } from "@/tests/mocks/analytics";
import { buildBlog } from "@/tests/fixtures/blogs";
import { renderWithUser } from "@/tests/helpers/render";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const scene = vi.hoisted(() => ({
  firstFrame: Promise.resolve(),
  resize: vi.fn(),
  setVisible: vi.fn(),
  setHover: vi.fn(),
  setPointer: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  destroy: vi.fn(),
}));
const createCoverScene = vi.hoisted(() => vi.fn(async () => scene));
const hasWebGPU = vi.hoisted(() => vi.fn(async () => true));

vi.mock("@/lib/gpu/coverScene", () => ({ createCoverScene }));
vi.mock("@/lib/gpu/support", () => ({ hasWebGPU }));

const blogs = [
  buildBlog({
    id: "sass-colors",
    title: "Mastering Color Variables in Sass",
    platform: "Medium",
    date: "2023-10-01",
    description: "Themeable stylesheets.",
    url: "https://medium.com/@test/sass-colors",
  }),
  buildBlog({
    id: "twitter-like",
    title: "New Twitter Like Animation",
    platform: "Dev.to",
    date: "2023-09-01",
    url: "https://dev.to/test/twitter-like",
    thumbnail: "https://miro.medium.com/cover.png",
  }),
  buildBlog({ id: "third", title: "Third Post" }),
];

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

const card = (title: string) =>
  screen.getByRole("link", { name: new RegExp(`^Read article: ${title}`) })
    .parentElement!;
const grid = () => document.querySelector<HTMLElement>(".cover-grid")!;

afterEach(() => {
  Reflect.deleteProperty(navigator, "gpu");
});

describe("<BlogIndex />", () => {
  it("lists every article as an h2 card linking out in a new, safe tab", () => {
    renderWithUser(<BlogIndex blogs={blogs} />);

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)
    ).toEqual(blogs.map((b) => b.title));

    const link = screen.getByRole("link", {
      name: "Read article: New Twitter Like Animation on Dev.to",
    });
    expect(link).toHaveAttribute("href", "https://dev.to/test/twitter-like");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveTextContent("Dev.to");
    expect(link).toHaveTextContent("Sep 1, 2023");
    expect(link).toHaveTextContent("02");
  });

  it("gives each card its own tone and keeps the art decorative", () => {
    renderWithUser(<BlogIndex blogs={blogs} />);
    const first = card("Mastering Color");
    const tones = coverTones(blogs.map((b) => b.id));
    expect(first.style.getPropertyValue("--tone-a")).toBe(tones[0]![0]);
    expect(card("Third Post").style.getPropertyValue("--tone-c")).toBe(
      tones[2]![2]
    );
    expect(first.querySelector("canvas")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    expect(first.querySelector(".cover-tag")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
  });

  it("sets the title on the cover and the facts below it", () => {
    renderWithUser(<BlogIndex blogs={blogs} />);
    const first = card("Mastering Color");
    expect(
      within(first.querySelector<HTMLElement>(".cover-art")!).getByRole(
        "heading",
        { level: 2, name: "Mastering Color Variables in Sass" }
      )
    ).toBeInTheDocument();
    expect(first.querySelector(".cover-body")).toHaveTextContent(
      "Medium" + "Oct 1, 2023" + "Themeable stylesheets."
    );
  });

  it("shows the cover image when an article has one, a live canvas otherwise", () => {
    renderWithUser(<BlogIndex blogs={blogs} />);
    expect(
      card("New Twitter").querySelector(".cover-photo img")
    ).toHaveAttribute("src", "https://miro.medium.com/cover.png");
    expect(card("New Twitter").querySelector("canvas")).toBeNull();
    expect(
      card("Mastering Color").querySelector("canvas.cover-canvas")
    ).not.toBeNull();
  });

  it("tracks a BLOG_VIEW event with title and platform on click", async () => {
    const { user } = renderWithUser(<BlogIndex blogs={blogs} />);
    await user.click(
      within(card("New Twitter")).getByRole("heading", { level: 2 })
    );
    expect(trackUserAction).toHaveBeenCalledWith(AnalyticsEvents.BLOG_VIEW, {
      blog_title: "New Twitter Like Animation",
      platform: "Dev.to",
    });
  });

  it("never fetches the scene without WebGPU", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    hasWebGPU.mockResolvedValueOnce(false);
    render(<BlogIndex blogs={blogs} />);
    await vi.waitFor(() => expect(hasWebGPU).toHaveBeenCalled());
    await Promise.resolve();
    expect(createCoverScene).not.toHaveBeenCalled();
    expect(grid()).not.toHaveAttribute("data-live");
  });

  it("boots one scene for the canvas covers, each with its seed and tone", async () => {
    vi.stubGlobal("IntersectionObserver", OnScreen);
    Object.defineProperty(navigator, "gpu", { value: {}, configurable: true });
    const { unmount } = render(<BlogIndex blogs={blogs} />);

    await vi.waitFor(() => expect(grid()).toHaveAttribute("data-live"));
    const [canvases, options] = createCoverScene.mock.calls[0] as unknown as [
      HTMLCanvasElement[],
      { covers: { seed: number; tone: unknown }[]; still: boolean },
    ];
    // The card with a cover image has no canvas.
    expect(canvases).toHaveLength(2);
    expect(options.covers.map((c) => c.seed)).toEqual([
      coverSeed("sass-colors"),
      coverSeed("third"),
    ]);
    expect(options.covers[1]?.tone).toEqual(
      coverTones(blogs.map((b) => b.id))[2]!.map(hexToRgb)
    );
    expect(options.still).toBe(false);
    expect(scene.start).toHaveBeenCalled();

    unmount();
    expect(scene.destroy).toHaveBeenCalled();
  });
});
