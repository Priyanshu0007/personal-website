import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render } from "@testing-library/react";
import MsClarity from "@/components/MsClarity";

const env = vi.hoisted(() => ({ envConfig: { clarityProjectId: "" } }));
vi.mock("@/utils/envConfig", () => env);

const tag = () => document.querySelector<HTMLScriptElement>("#ms-clarity");

beforeEach(() => {
  env.envConfig.clarityProjectId = "";
});

afterEach(() => {
  tag()?.remove();
  window.clarity = undefined;
});

describe("<MsClarity />", () => {
  it("does nothing when no Clarity project id is configured", () => {
    const { container } = render(<MsClarity />);
    window.dispatchEvent(new Event("pointerdown"));
    expect(container).toBeEmptyDOMElement();
    expect(window.clarity).toBeUndefined();
    expect(tag()).toBeNull();
  });

  it("queues calls right away, before the tag has loaded", () => {
    env.envConfig.clarityProjectId = "abc123xyz";
    render(<MsClarity />);

    window.clarity?.("event", "theme_toggle");
    const queue = (window.clarity as { q?: unknown[][] } | undefined)?.q;
    expect(queue).toEqual([["event", "theme_toggle"]]);
  });

  it("loads the tag only on the visitor's first interaction", () => {
    env.envConfig.clarityProjectId = "abc123xyz";
    render(<MsClarity />);
    expect(tag()).toBeNull();

    act(() => {
      window.dispatchEvent(new Event("keydown"));
    });

    expect(tag()).toHaveAttribute(
      "src",
      "https://www.clarity.ms/tag/abc123xyz"
    );
    expect(tag()?.async).toBe(true);
  });

  it("loads the tag once", () => {
    env.envConfig.clarityProjectId = "abc123xyz";
    render(<MsClarity />);
    render(<MsClarity />);
    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
    });
    expect(document.querySelectorAll("#ms-clarity")).toHaveLength(1);
  });

  it("never loads the tag after unmounting", () => {
    env.envConfig.clarityProjectId = "abc123xyz";
    const { unmount } = render(<MsClarity />);
    unmount();
    window.dispatchEvent(new Event("pointerdown"));
    expect(tag()).toBeNull();
  });
});
