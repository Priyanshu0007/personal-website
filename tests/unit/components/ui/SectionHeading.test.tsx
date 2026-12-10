import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SectionHeading from "@/components/ui/SectionHeading";

describe("<SectionHeading />", () => {
  it("renders the title as an h2 by default", () => {
    render(<SectionHeading title="Featured Work" />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Featured Work" })
    ).toBeInTheDocument();
  });

  it("renders the title as an h1 when `as='h1'`", () => {
    render(<SectionHeading title="All Projects" as="h1" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "All Projects" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("renders the subtitle only when provided", () => {
    const { rerender } = render(<SectionHeading title="Title" />);
    expect(screen.queryByText("A subtitle")).not.toBeInTheDocument();

    rerender(<SectionHeading title="Title" subtitle="A subtitle" />);
    expect(screen.getByText("A subtitle")).toBeInTheDocument();
  });

  it("is left-aligned by default and centered when `align='center'`", () => {
    const { container, rerender } = render(<SectionHeading title="T" />);
    expect(container.firstElementChild).toHaveClass("text-left");

    rerender(<SectionHeading title="T" align="center" />);
    expect(container.firstElementChild).toHaveClass("text-center");
    expect(container.firstElementChild).not.toHaveClass("text-left");
  });

  it("hides the decorative accent from assistive technology", () => {
    const { container } = render(<SectionHeading title="T" />);
    const decoration = container.querySelector("[aria-hidden='true']");
    expect(decoration).toBeInTheDocument();
    expect(decoration?.querySelectorAll("span")).toHaveLength(2);
  });

  it("uses the primary color as the default accent", () => {
    const { container } = render(<SectionHeading title="T" />);
    const dot = container.querySelector<HTMLSpanElement>(
      "[aria-hidden='true'] span"
    );
    // jsdom cannot resolve CSS variables, so read the inline style directly.
    expect(dot?.style.backgroundColor).toBe("var(--color-primary)");
    expect(dot?.style.boxShadow).toBe("0 0 12px var(--color-primary)");
  });

  it("applies a custom accent color to the dot and the line", () => {
    const { container } = render(
      <SectionHeading title="T" accent="rgb(255, 0, 0)" />
    );
    const [dot, line] = Array.from(
      container.querySelectorAll<HTMLSpanElement>("[aria-hidden='true'] span")
    );
    expect(dot).toHaveStyle({ backgroundColor: "rgb(255, 0, 0)" });
    expect(line?.style.background).toContain("rgb(255, 0, 0)");
  });
});
