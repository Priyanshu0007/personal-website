import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import type { ComponentType } from "react";
import BlogsLoading from "@/app/blogs/loading";
import ProjectsLoading from "@/app/projects/loading";
import ProjectDetailLoading from "@/app/projects/[slug]/loading";

describe.each<[string, ComponentType]>([
  ["app/blogs/loading", BlogsLoading],
  ["app/projects/loading", ProjectsLoading],
  ["app/projects/[slug]/loading", ProjectDetailLoading],
])("%s", (_name, Loading) => {
  it("renders pulsing skeleton placeholders", () => {
    const { container } = render(<Loading />);
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(
      3
    );
  });

  it("contains no real content (no text, links or buttons)", () => {
    const { container } = render(<Loading />);
    expect(container.textContent?.trim()).toBe("");
    expect(container.querySelectorAll("a, button, input")).toHaveLength(0);
  });
});

describe("app/blogs/loading", () => {
  it("renders four cover card placeholders", () => {
    const { container } = render(<BlogsLoading />);
    expect(container.querySelectorAll("[data-skeleton-card]")).toHaveLength(4);
  });
});
