import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render } from "@testing-library/react";
import FirebaseAnalytics, {
  PAGE_VIEW_DELAY_MS,
} from "@/components/FirebaseAnalytics";
import { setPathname, setSearchParams } from "@/tests/mocks/next-navigation";
import { trackEvent } from "@/tests/mocks/firebase";

vi.mock("@/lib/firebase", () => import("@/tests/mocks/firebase"));

/** The visitor does something: page views (and Firebase) may load now. */
const interact = () =>
  act(async () => {
    window.dispatchEvent(new Event("pointerdown"));
  });

beforeEach(() => {
  document.title = "Test Page";
});

afterEach(() => {
  vi.useRealTimers();
});

describe("<FirebaseAnalytics />", () => {
  it("renders nothing visible", () => {
    const { container } = render(<FirebaseAnalytics />);
    expect(container).toBeEmptyDOMElement();
  });

  it("waits for the first interaction before tracking anything", async () => {
    setPathname("/projects");
    render(<FirebaseAnalytics />);
    await act(async () => {});
    expect(trackEvent).not.toHaveBeenCalled();

    await interact();

    await vi.waitFor(() =>
      expect(trackEvent).toHaveBeenCalledWith("page_view", {
        page_path: "/projects",
        page_location: window.location.href,
        page_title: "Test Page",
      })
    );
  });

  it("tracks the page view anyway once the visitor has stayed a while", async () => {
    vi.useFakeTimers();
    setPathname("/");
    render(<FirebaseAnalytics />);
    await act(async () => {
      vi.advanceTimersByTime(PAGE_VIEW_DELAY_MS);
    });
    vi.useRealTimers();

    await vi.waitFor(() =>
      expect(trackEvent).toHaveBeenCalledWith(
        "page_view",
        expect.objectContaining({ page_path: "/" })
      )
    );
  });

  it("includes the query string in page_path", async () => {
    setPathname("/projects");
    setSearchParams({ category: "react-js", sort: "oldest" });
    render(<FirebaseAnalytics />);
    await interact();

    await vi.waitFor(() =>
      expect(trackEvent).toHaveBeenCalledWith(
        "page_view",
        expect.objectContaining({
          page_path: "/projects?category=react-js&sort=oldest",
        })
      )
    );
  });

  it("tracks again on client-side navigation, once per route", async () => {
    setPathname("/");
    const { rerender } = render(<FirebaseAnalytics />);
    await interact();
    rerender(<FirebaseAnalytics />);
    await vi.waitFor(() => expect(trackEvent).toHaveBeenCalledTimes(1));

    setPathname("/blogs");
    rerender(<FirebaseAnalytics />);

    await vi.waitFor(() => expect(trackEvent).toHaveBeenCalledTimes(2));
    expect(trackEvent).toHaveBeenLastCalledWith(
      "page_view",
      expect.objectContaining({ page_path: "/blogs" })
    );
  });
});
