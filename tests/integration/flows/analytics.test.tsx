/**
 * Integration: user interactions reach BOTH analytics providers.
 *
 *   component → trackUserAction (real) → lib/firebase trackEvent (real, loaded lazily) → Firebase SDK (mocked)
 *                                      → window.clarity (stubbed)
 *
 * Only the Firebase SDK packages and the Clarity global are faked.
 */
import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import ProjectCard from "@/components/ui/ProjectCard";
import BlogCard from "@/components/ui/BlogCard";
import Footer from "@/components/layout/Footer";
import { renderWithUser } from "@/tests/helpers/render";
import { buildProject } from "@/tests/fixtures/projects";
import { buildBlog } from "@/tests/fixtures/blogs";
import { loadFirebase } from "@/lib/analytics";

const sdk = vi.hoisted(() => ({
  logEvent: vi.fn(),
  analyticsInstance: { kind: "analytics" },
}));

vi.mock("firebase/app", () => ({
  initializeApp: vi.fn(() => ({ name: "[DEFAULT]" })),
  getApps: vi.fn(() => []),
}));
vi.mock("firebase/analytics", () => ({
  isSupported: vi.fn(async () => true),
  getAnalytics: vi.fn(() => sdk.analyticsInstance),
  logEvent: sdk.logEvent,
}));

// Firebase only starts analytics when it is configured. envConfig reads the
// env once at import time, so this has to run before any import (hoisted).
vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "test-key");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "test-project");
});

// The app loads Firebase lazily, on the first event. Load it now, while the
// env stubs above are still in place (they are reset before each test).
await loadFirebase();

let clarity: Mock<(...args: unknown[]) => void>;

beforeEach(() => {
  clarity = vi.fn<(...args: unknown[]) => void>();
  window.clarity = clarity;
});

describe("Analytics pipeline", () => {
  it("a project card click is logged to Firebase and Clarity", async () => {
    const { user } = renderWithUser(
      <ProjectCard
        project={buildProject({ slug: "kanban", title: "Kanban" })}
      />
    );

    await user.click(
      screen.getByRole("link", { name: "View project: Kanban" })
    );

    await waitFor(() =>
      expect(sdk.logEvent).toHaveBeenCalledWith(
        sdk.analyticsInstance,
        "project_view",
        {
          project_slug: "kanban",
          project_name: "Kanban",
        }
      )
    );
    expect(clarity).toHaveBeenCalledWith("event", "project_view");
    expect(clarity).toHaveBeenCalledWith("set", "project_slug", "kanban");
    expect(clarity).toHaveBeenCalledWith("set", "project_name", "Kanban");
  });

  it("a blog card click is logged with platform metadata", async () => {
    const { user } = renderWithUser(
      <BlogCard
        blog={buildBlog({ title: "RSC Deep Dive", platform: "Hashnode" })}
        index={0}
      />
    );

    await user.click(screen.getByRole("link"));

    await waitFor(() =>
      expect(sdk.logEvent).toHaveBeenCalledWith(
        sdk.analyticsInstance,
        "blog_view",
        {
          blog_title: "RSC Deep Dive",
          platform: "Hashnode",
        }
      )
    );
    expect(clarity).toHaveBeenCalledWith("set", "platform", "Hashnode");
  });

  it("footer social clicks record the platform and the location", async () => {
    const { user } = renderWithUser(
      <Footer
        name="Test"
        socials={{
          github: "https://github.com/t",
          linkedin: "https://linkedin.com/t",
          medium: "https://medium.com/t",
          devto: "https://dev.to/t",
        }}
      />
    );

    await user.click(
      screen.getByRole("link", { name: "Visit Medium Profile" })
    );

    await waitFor(() =>
      expect(sdk.logEvent).toHaveBeenCalledWith(
        sdk.analyticsInstance,
        "social_link_click",
        {
          platform: "medium",
          location: "footer",
        }
      )
    );
    expect(clarity).toHaveBeenCalledWith("set", "location", "footer");
  });

  it("still logs to Firebase when Clarity has not loaded", async () => {
    window.clarity = undefined;
    const { user } = renderWithUser(
      <ProjectCard project={buildProject({ slug: "x", title: "X" })} />
    );

    await user.click(screen.getByRole("link"));

    await waitFor(() => expect(sdk.logEvent).toHaveBeenCalledTimes(1));
    expect(clarity).not.toHaveBeenCalled();
  });
});
