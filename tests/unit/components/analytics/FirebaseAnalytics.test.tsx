import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import FirebaseAnalytics from "@/components/FirebaseAnalytics";
import { setPathname, setSearchParams } from "@/tests/mocks/next-navigation";

const firebase = vi.hoisted(() => ({
  trackEvent: vi.fn(async () => {}),
  analytics: null as Promise<unknown> | null,
}));

vi.mock("@/lib/firebase", () => ({
  get analytics() {
    return firebase.analytics;
  },
  trackEvent: firebase.trackEvent,
}));

beforeEach(() => {
  firebase.analytics = null;
  document.title = "Test Page";
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("<FirebaseAnalytics />", () => {
  it("renders nothing visible", () => {
    const { container } = render(<FirebaseAnalytics />);
    expect(container).toBeEmptyDOMElement();
  });

  it("tracks a page_view for the current route", () => {
    setPathname("/projects");
    render(<FirebaseAnalytics />);

    expect(firebase.trackEvent).toHaveBeenCalledWith("page_view", {
      page_path: "/projects",
      page_location: window.location.href,
      page_title: "Test Page",
    });
  });

  it("includes the query string in page_path", () => {
    setPathname("/projects");
    setSearchParams({ category: "react-js", sort: "oldest" });
    render(<FirebaseAnalytics />);

    expect(firebase.trackEvent).toHaveBeenCalledWith(
      "page_view",
      expect.objectContaining({
        page_path: "/projects?category=react-js&sort=oldest",
      })
    );
  });

  it("tracks again on client-side navigation, once per route", () => {
    setPathname("/");
    const { rerender } = render(<FirebaseAnalytics />);
    rerender(<FirebaseAnalytics />);
    expect(firebase.trackEvent).toHaveBeenCalledTimes(1);

    setPathname("/blogs");
    rerender(<FirebaseAnalytics />);

    expect(firebase.trackEvent).toHaveBeenCalledTimes(2);
    expect(firebase.trackEvent).toHaveBeenLastCalledWith(
      "page_view",
      expect.objectContaining({ page_path: "/blogs" })
    );
  });

  it("logs once when Analytics initialises", async () => {
    firebase.analytics = Promise.resolve({ kind: "analytics" });
    render(<FirebaseAnalytics />);
    await waitFor(() =>
      expect(console.log).toHaveBeenCalledWith("Firebase Analytics initialized")
    );
  });

  it("stays quiet when Analytics is unsupported", async () => {
    firebase.analytics = Promise.resolve(null);
    render(<FirebaseAnalytics />);
    await Promise.resolve();
    expect(console.log).not.toHaveBeenCalled();
  });
});
