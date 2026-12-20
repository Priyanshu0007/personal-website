import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import StackList, { stackDepths } from "@/components/landing/StackList";

describe("stackDepths", () => {
  const card = (top: number, stickTop: number, height = 500) => ({
    top,
    stickTop,
    height,
  });

  it("is zero while every card still sits in the flow", () => {
    expect(
      stackDepths([card(104, 104), card(700, 122), card(1300, 140)])
    ).toEqual([0, 0, 0]);
  });

  it("buries a card as the next one slides from its bottom edge onto it", () => {
    // Card 1 starts covering at 104 + 500 = 604 and is stuck at 122.
    const half = 604 - (604 - 122) / 2;
    expect(stackDepths([card(104, 104), card(half, 122)])[0]).toBeCloseTo(0.5);
    expect(stackDepths([card(104, 104), card(122, 122)])).toEqual([1, 0]);
  });

  it("adds up every card on top", () => {
    const depths = stackDepths([
      card(104, 104),
      card(122, 122),
      card(140, 140),
      card(158, 158),
    ]);
    expect(depths).toEqual([3, 2, 1, 0]);
  });
});

describe("<StackList />", () => {
  it("renders its cards as an ordered list", () => {
    render(
      <StackList>
        <li className="stack-card">One</li>
        <li className="stack-card">Two</li>
      </StackList>
    );
    expect(screen.getByRole("list").tagName).toBe("OL");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("leaves the plain stack under reduced motion", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("reduce"),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList
    );
    render(
      <StackList>
        <li className="stack-card">One</li>
      </StackList>
    );
    expect(screen.getByRole("listitem").style.getPropertyValue("--depth")).toBe(
      ""
    );
  });

  describe("from md up", () => {
    /** md+ media; `wide` flips what `(min-width: 768px)` answers. */
    const screenWidth = (wide: { matches: boolean }) => {
      const listeners: Array<() => void> = [];
      vi.spyOn(window, "matchMedia").mockImplementation(
        (query: string) =>
          ({
            get matches() {
              return query === "(min-width: 768px)" && wide.matches;
            },
            media: query,
            addEventListener: (_: string, listener: () => void) =>
              listeners.push(listener),
            removeEventListener: () => {},
          }) as unknown as MediaQueryList
      );
      return () => listeners.forEach((listener) => listener());
    };

    /** Lays the cards out: rect top, sticky `top` and a 500px height. */
    const layOut = (tops: number[], stickTops: number[]) => {
      screen.getAllByRole("listitem").forEach((card, i) => {
        card.style.top = `${stickTops[i]}px`;
        card.getBoundingClientRect = () => ({ top: tops[i] }) as DOMRect;
        Object.defineProperty(card, "offsetHeight", {
          value: 500,
          configurable: true,
        });
      });
    };

    const depth = (card: HTMLElement) => card.style.getPropertyValue("--depth");

    function Pile() {
      return (
        <StackList>
          <li className="stack-card">One</li>
          <li className="stack-card">Two</li>
          <li className="stack-card">Three</li>
        </StackList>
      );
    }

    it("writes how buried each card is as the page scrolls", async () => {
      screenWidth({ matches: true });
      // Cards in the flow: nothing buried yet.
      render(<Pile />);
      const cards = screen.getAllByRole("listitem");
      expect(cards.map(depth)).toEqual(["0.000", "0.000", "0.000"]);

      // Scrolled: every card stuck, so each carries the ones on top of it.
      layOut([104, 122, 140], [104, 122, 140]);
      window.dispatchEvent(new Event("resize"));
      await vi.waitFor(() =>
        expect(cards.map(depth)).toEqual(["2.000", "1.000", "0.000"])
      );

      layOut([104, 122, 900], [104, 122, 140]);
      window.dispatchEvent(new Event("scroll"));
      await vi.waitFor(() =>
        expect(cards.map(depth)).toEqual(["1.000", "0.000", "0.000"])
      );
    });

    it("drops back to the plain stack when the window narrows to a phone", async () => {
      const wide = { matches: true };
      const change = screenWidth(wide);
      render(<Pile />);
      layOut([104, 122, 140], [104, 122, 140]);
      window.dispatchEvent(new Event("resize"));
      const cards = screen.getAllByRole("listitem");
      await vi.waitFor(() => expect(depth(cards[0]!)).toBe("2.000"));

      wide.matches = false;
      change();
      await vi.waitFor(() => expect(cards.map(depth)).toEqual(["", "", ""]));
    });

    it("stops listening to the scroll once it unmounts", () => {
      screenWidth({ matches: true });
      const remove = vi.spyOn(window, "removeEventListener");
      const { unmount } = render(<Pile />);
      unmount();
      expect(remove).toHaveBeenCalledWith("scroll", expect.any(Function));
      expect(remove).toHaveBeenCalledWith("resize", expect.any(Function));
    });
  });
});
