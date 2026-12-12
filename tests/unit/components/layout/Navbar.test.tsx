import { describe, it, expect, vi } from "vitest";
import { screen, within, act, waitFor } from "@testing-library/react";
import Navbar from "@/components/layout/Navbar";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { setPathname } from "@/tests/mocks/next-navigation";
import { renderWithUser } from "@/tests/helpers/render";
import personal from "@/data/personal.json";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));
vi.mock("@/components/ui/ThemeToggle", () => ({
  default: ({ className, id }: { className?: string; id?: string }) => (
    <button data-testid="theme-toggle" id={id} className={className}>
      theme
    </button>
  ),
}));

const props = {
  name: personal.name,
  shortName: personal.shortName,
  navigation: personal.navigation,
  socials: {
    github: personal.socials.github,
    linkedin: personal.socials.linkedin,
  },
};

const renderNavbar = () => renderWithUser(<Navbar {...props} />);
const mainNav = () => screen.getByRole("navigation", { name: "Main" });

/** Inline links: everything except Home (the mark) and Resume (the CTA). */
const inline = personal.navigation.filter(
  (item) => item.href !== "/" && item.label !== "Resume"
);

function scrollTo(y: number) {
  Object.defineProperty(window, "scrollY", {
    value: y,
    configurable: true,
    writable: true,
  });
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}

describe("<Navbar />", () => {
  describe("branding", () => {
    it("links the logo mark and name home", () => {
      renderNavbar();
      const logo = screen.getByRole("link", {
        name: `${personal.name} — home`,
      });
      expect(logo).toHaveAttribute("id", "nav-logo");
      expect(within(logo).getByTestId("logo-mark")).toHaveAttribute(
        "aria-hidden",
        "true"
      );
      expect(logo).toHaveAttribute("href", "/");
      expect(within(logo).getByText(personal.name)).toBeInTheDocument();
      // Every bit of visible text is in the accessible name (WCAG 2.5.3):
      // the monogram is drawn by CSS, not text.
      expect(within(logo).getByTestId("logo-mark")).toBeEmptyDOMElement();
      expect(logo.querySelector(".sr-only")).toBeNull();
    });

    it("tracks a logo click as Home", async () => {
      const { user } = renderNavbar();
      await user.click(document.getElementById("nav-logo") as HTMLElement);
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.NAV_LINK_CLICK,
        { link_name: "Home", destination: "/", location: "navbar" }
      );
    });
  });

  describe("inline links", () => {
    it("renders every entry except Home and Resume, in order, with stable ids", () => {
      renderNavbar();
      const links = within(mainNav())
        .getAllByRole("listitem")
        .map((li) => within(li).getByRole("link"));
      expect(links.map((l) => l.textContent)).toEqual(
        inline.map((n) => n.label)
      );
      for (const item of inline) {
        expect(
          document.getElementById(`nav-${item.label.toLowerCase()}-desktop`)
        ).toHaveAttribute("href", item.href);
      }
    });

    it.each(inline.map((n) => [n.href, n.label]))(
      "marks %s (%s) as the current page",
      (href, label) => {
        setPathname(href);
        renderNavbar();
        const current = within(mainNav()).getByRole("link", {
          current: "page",
        });
        expect(current).toHaveTextContent(label);
      }
    );

    it("marks a nested route's section as current", () => {
      setPathname("/projects/kanban");
      renderNavbar();
      expect(
        within(mainNav()).getByRole("link", { current: "page" })
      ).toHaveTextContent("Projects");
    });

    it("tracks NAV_LINK_CLICK with label, destination and location", async () => {
      const { user } = renderNavbar();
      await user.click(
        document.getElementById("nav-projects-desktop") as HTMLElement
      );
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.NAV_LINK_CLICK,
        { link_name: "Projects", destination: "/projects", location: "navbar" }
      );
    });

    it("offers Resume as the call to action", () => {
      renderNavbar();
      const resume = document.getElementById("nav-resume-desktop");
      expect(resume).toHaveAttribute("href", "/resume");
      expect(resume).toHaveTextContent("Resume");
    });

    it("renders one theme toggle in the bar", () => {
      renderNavbar();
      expect(screen.getAllByTestId("theme-toggle")).toHaveLength(1);
    });
  });

  describe("scroll", () => {
    it("tucks into a narrower pill once the page scrolls", async () => {
      renderNavbar();
      expect(mainNav()).toHaveClass("max-w-full");
      scrollTo(200);
      await waitFor(() => expect(mainNav()).toHaveClass("max-w-[820px]"));
      scrollTo(0);
      await waitFor(() => expect(mainNav()).toHaveClass("max-w-full"));
    });
  });

  describe("mobile tab bar", () => {
    const tabs = () => screen.getByRole("navigation", { name: "Tabs" });

    it("renders a tab per navigation entry, in order, with stable ids", () => {
      renderNavbar();
      const links = within(tabs()).getAllByRole("link");
      expect(links.map((l) => l.textContent)).toEqual(
        personal.navigation.map((n) => n.label)
      );
      for (const item of personal.navigation) {
        const tab = document.getElementById(
          `nav-${item.label.toLowerCase()}-mobile`
        );
        expect(tab).toHaveAttribute("href", item.href);
        expect(tab?.querySelector("svg")).toHaveAttribute(
          "aria-hidden",
          "true"
        );
      }
    });

    it.each(personal.navigation.map((n) => [n.href, n.label]))(
      "puts the sliding pill on %s (%s)",
      (href, label) => {
        setPathname(href);
        renderNavbar();
        const current = within(tabs()).getByRole("link", { current: "page" });
        expect(current).toHaveTextContent(label);
        expect(tabs().querySelectorAll(".bg-text")).toHaveLength(1);
        expect(current.querySelector(".bg-text")).toBeInTheDocument();
      }
    );

    it("tracks a tab tap with location tabbar", async () => {
      const { user } = renderNavbar();
      await user.click(
        document.getElementById("nav-uses-mobile") as HTMLElement
      );
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.NAV_LINK_CLICK,
        { link_name: "Uses", destination: "/uses", location: "tabbar" }
      );
    });

    it("folds the labels while scrolling down and restores them on the way up", async () => {
      renderNavbar();
      expect(tabs()).not.toHaveAttribute("data-compact");
      scrollTo(400);
      await waitFor(() => expect(tabs()).toHaveAttribute("data-compact"));
      scrollTo(300);
      await waitFor(() => expect(tabs()).not.toHaveAttribute("data-compact"));
    });

    it("always shows the labels near the top", async () => {
      renderNavbar();
      scrollTo(400);
      await waitFor(() => expect(tabs()).toHaveAttribute("data-compact"));
      scrollTo(20);
      await waitFor(() => expect(tabs()).not.toHaveAttribute("data-compact"));
    });
  });
});
