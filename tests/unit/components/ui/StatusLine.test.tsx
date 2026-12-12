import { describe, it, expect } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithUser } from "@/tests/helpers/render";
import StatusLine from "@/components/ui/StatusLine";

const line = (container: HTMLElement) =>
  container.querySelector<HTMLElement>(".status-line");

describe("components/ui/StatusLine", () => {
  it("starts with the line stopped and the block fallen off it", () => {
    const { container } = renderWithUser(<StatusLine />);
    expect(line(container)).toHaveAttribute("data-phase", "stopped");
    expect(screen.getByRole("status")).toHaveTextContent("Line stopped");
    expect(
      screen.getByRole("button", { name: "Put it back on the line" })
    ).toBeInTheDocument();
  });

  it("keeps the drawing out of the accessibility tree", () => {
    const { container } = renderWithUser(<StatusLine />);
    expect(
      container.querySelector("svg.status-art[aria-hidden='true']")
    ).toBeInTheDocument();
  });

  it("restarts the line from the button", async () => {
    const { user, container } = renderWithUser(<StatusLine />);
    await user.click(
      screen.getByRole("button", { name: "Put it back on the line" })
    );
    expect(line(container)).not.toHaveAttribute("data-phase", "stopped");
    expect(screen.getByRole("status")).toHaveTextContent("Line running");
  });

  it("restarts the line when the fallen block itself is clicked", async () => {
    const { user, container } = renderWithUser(<StatusLine />);
    await user.click(screen.getByTestId("status-block"));
    expect(line(container)).not.toHaveAttribute("data-phase", "stopped");
  });

  it("counts every product that rides off the end, and resets", async () => {
    const { user, container } = renderWithUser(<StatusLine />);
    await user.click(
      screen.getByRole("button", { name: "Put it back on the line" })
    );
    const art = container.querySelector("svg.status-art");
    if (!art) throw new Error("drawing missing");
    // A CSS animation loop has no user-facing trigger to simulate, and jsdom
    // has no AnimationEvent: hand-make the event with its animation name.
    // Without AnimationEvent, React listens for the WebKit-prefixed name
    // when the style object knows it.
    const type =
      "AnimationEvent" in window ||
      !("WebkitAnimation" in document.createElement("div").style)
        ? "animationiteration"
        : "webkitAnimationIteration";
    const loop = (animationName: string) => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, "animationName", { value: animationName });
      fireEvent(art, event);
    };
    loop("status-ride");
    loop("status-ride");
    loop("status-alarm");
    expect(screen.getByText("2 shipped")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Knock it off again" })
    );
    expect(line(container)).toHaveAttribute("data-phase", "stopped");
    expect(screen.queryByText(/shipped/)).not.toBeInTheDocument();
  });
});
