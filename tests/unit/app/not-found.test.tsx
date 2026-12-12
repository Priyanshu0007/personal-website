import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import NotFound from "@/app/not-found";
import ProjectNotFound from "@/app/projects/[slug]/not-found";

describe("app/not-found (global 404)", () => {
  it("explains the page is missing with an h1", () => {
    render(<NotFound />);
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "This page fell off the line",
      })
    ).toBeInTheDocument();
  });

  it("offers a clearly labelled way back home", () => {
    render(<NotFound />);
    const link = screen.getByRole("link", { name: "Return to the home page" });
    expect(link).toHaveAttribute("href", "/");
    expect(link).toHaveAttribute("data-scroll", "false");
  });

  it("keeps the line drawing out of the accessibility tree", () => {
    const { container } = render(<NotFound />);
    expect(
      container.querySelector("svg.status-art[aria-hidden='true']")
    ).toBeInTheDocument();
  });

  it("also offers the projects list", () => {
    render(<NotFound />);
    expect(
      screen.getByRole("link", { name: "See the projects" })
    ).toHaveAttribute("href", "/projects");
  });
});

describe("app/projects/[slug]/not-found", () => {
  it("explains that the project does not exist", () => {
    render(<ProjectNotFound />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Project Not Found" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/doesn't exist or has been removed/)
    ).toBeInTheDocument();
  });

  it("links back to the full projects list", () => {
    render(<ProjectNotFound />);
    const link = screen.getByRole("link", { name: "Browse all projects" });
    expect(link).toHaveAttribute("href", "/projects");
    expect(link).toHaveAttribute("id", "not-found-back");
  });
});
