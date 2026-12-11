import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import BlockMark, { MARK_HEIGHT, MARK_WIDTH } from "@/components/ui/BlockMark";

describe("<BlockMark />", () => {
  it("builds the PG monogram from 19 blocks with one accent", () => {
    const { container } = render(<BlockMark />);
    const rects = container.querySelectorAll("rect");
    expect(rects).toHaveLength(19);
    expect(container.querySelectorAll("rect.fill-primary")).toHaveLength(1);
    expect(container.querySelector("svg")).toHaveAttribute(
      "viewBox",
      `0 0 ${MARK_WIDTH} ${MARK_HEIGHT}`
    );
  });

  it("is decorative unless it gets a title", () => {
    const { container, rerender } = render(<BlockMark />);
    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    rerender(<BlockMark title="PG" />);
    expect(screen.getByRole("img", { name: "PG" })).toBeInTheDocument();
  });

  it("adds per-block animation variables only when animated", () => {
    const { container, rerender } = render(<BlockMark />);
    expect(container.querySelector("[data-block]")).toBeNull();
    rerender(<BlockMark animated />);
    const blocks = container.querySelectorAll<SVGRectElement>("[data-block]");
    expect(blocks).toHaveLength(19);
    expect(blocks[3]?.style.getPropertyValue("--i")).toBe("3");
    expect(blocks[0]?.style.getPropertyValue("--dx")).toMatch(/px$/);
  });
});
