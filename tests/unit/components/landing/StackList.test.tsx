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
});
