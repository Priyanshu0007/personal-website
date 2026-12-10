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
  default: ({ className }: { className?: string }) => (
    <button data-testid="theme-toggle" className={className}>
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
const desktopMenu = () => screen.getByRole("menubar");
const desktopHeader = () => document.querySelector("header") as HTMLElement;

/**
 * Framer Motion's useScroll() measures the document's scrolling element.
 * jsdom has no layout, so fake the measurements and fire a scroll event.
 */
function scrollTo(y: number) {
  const root = document.documentElement;
  Object.defineProperty(root, "scrollTop", { value: y, configurable: true });
  Object.defineProperty(root, "scrollHeight", {
    value: 5000,
    configurable: true,
  });
  Object.defineProperty(root, "clientHeight", {
    value: 800,
    configurable: true,
  });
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
    it("links the logo home on desktop and mobile with the owner's name", () => {
      renderNavbar();
      const logos = screen.getAllByRole("link", {
        name: `Home - ${personal.name}`,
      });
      expect(logos.map((l) => l.id).sort()).toEqual([
        "nav-logo-desktop",
        "nav-logo-mobile",
      ]);
      for (const logo of logos) expect(logo).toHaveAttribute("href", "/");
    });

    it("shows the initials and full name", () => {
      renderNavbar();
      expect(
        screen.getAllByText(personal.shortName).length
      ).toBeGreaterThanOrEqual(2);
      expect(screen.getByText(personal.name)).toBeInTheDocument();
    });
  });

  describe("desktop navigation", () => {
    it("renders a menu item per navigation entry, in order", () => {
      renderNavbar();
      const items = within(desktopMenu()).getAllByRole("menuitem");
      expect(items.map((i) => i.textContent)).toEqual(
        personal.navigation.map((n) => n.label)
      );
      expect(items.map((i) => i.getAttribute("href"))).toEqual(
        personal.navigation.map((n) => n.href)
      );
    });

    it("gives each item a stable id", () => {
      renderNavbar();
      for (const item of personal.navigation) {
        expect(
          document.getElementById(`nav-${item.label.toLowerCase()}-desktop`)
        ).toBeInTheDocument();
      }
    });

    it.each(personal.navigation.map((n) => [n.href, n.label]))(
      "marks %s (%s) as the current page",
      (href, label) => {
        setPathname(href);
        renderNavbar();
        const current = within(desktopMenu()).getByRole("menuitem", {
          current: "page",
        });
        expect(current).toHaveTextContent(label);
        expect(current).toHaveClass("bg-primary");
        expect(
          within(desktopMenu()).getAllByRole("menuitem", { current: false })
        ).toHaveLength(personal.navigation.length - 1);
      }
    );

    it("marks nothing as current on a page outside the navigation", () => {
      setPathname("/projects/kanban");
      renderNavbar();
      expect(
        within(desktopMenu()).queryByRole("menuitem", { current: "page" })
      ).toBeNull();
    });

    it("tracks NAV_LINK_CLICK with label and destination", async () => {
      const { user } = renderNavbar();
      await user.click(
        within(desktopMenu()).getByRole("menuitem", { name: "Projects" })
      );
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.NAV_LINK_CLICK,
        {
          link_name: "Projects",
          destination: "/projects",
        }
      );
    });

    it("prefetches every route", () => {
      renderNavbar();
      for (const item of within(desktopMenu()).getAllByRole("menuitem")) {
        expect(item).toHaveAttribute("data-prefetch", "true");
      }
    });
  });

  describe("social links", () => {
    it("opens GitHub and LinkedIn in a new, safe tab", () => {
      renderNavbar();
      const github = within(desktopMenu()).getByRole("link", {
        name: "Visit GitHub Profile",
      });
      const linkedin = within(desktopMenu()).getByRole("link", {
        name: "Visit LinkedIn Profile",
      });
      expect(github).toHaveAttribute("href", personal.socials.github);
      expect(linkedin).toHaveAttribute("href", personal.socials.linkedin);
      for (const link of [github, linkedin]) {
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
    });

    it.each([
      ["Visit GitHub Profile", "github"],
      ["Visit LinkedIn Profile", "linkedin"],
    ])("tracks SOCIAL_LINK_CLICK for %s", async (name, platform) => {
      const { user } = renderNavbar();
      await user.click(within(desktopMenu()).getByRole("link", { name }));
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.SOCIAL_LINK_CLICK,
        {
          platform,
        }
      );
    });
  });

  describe("theme toggles", () => {
    it("renders one toggle on desktop and one on mobile", () => {
      renderNavbar();
      expect(screen.getAllByTestId("theme-toggle")).toHaveLength(2);
    });
  });

  describe("mobile tab bar", () => {
    it("renders a tab per navigation entry with stable ids", () => {
      renderNavbar();
      for (const item of personal.navigation) {
        const tab = document.getElementById(
          `nav-${item.label.toLowerCase()}-mobile`
        );
        expect(tab).toHaveAttribute("href", item.href);
        expect(tab).toHaveTextContent(item.label);
        expect(tab?.querySelector("svg")).toBeInTheDocument();
      }
    });

    it("tracks mobile clicks with is_mobile", async () => {
      const { user } = renderNavbar();
      const tab = document.getElementById("nav-blogs-mobile");
      if (!tab) throw new Error("tab missing");
      await user.click(tab);
      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.NAV_LINK_CLICK,
        {
          link_name: "Blogs",
          destination: "/blogs",
          is_mobile: true,
        }
      );
    });

    it("falls back to a generic icon for unknown labels", () => {
      renderWithUser(
        <Navbar {...props} navigation={[{ label: "Talks", href: "/talks" }]} />
      );
      expect(
        document.getElementById("nav-talks-mobile")?.querySelector("svg")
      ).toHaveClass("lucide-file-text");
    });

    it("does not lock page scrolling (the drawer is closed)", () => {
      renderNavbar();
      expect(document.body.style.overflow).toBe("");
      expect(screen.queryByText("Social Profiles")).not.toBeInTheDocument();
    });
  });

  describe("scroll behaviour", () => {
    it("starts expanded at the top of the page", () => {
      renderNavbar();
      expect(desktopHeader()).toHaveClass("top-6");
      expect(desktopHeader()).not.toHaveClass("top-3");
    });

    it("shrinks once scrolled past 20px and expands again at the top", async () => {
      // jsdom has no document.scrollingElement, which Framer needs to attach
      // its window scroll listener.
      Object.defineProperty(document, "scrollingElement", {
        value: document.documentElement,
        configurable: true,
      });
      renderNavbar();

      scrollTo(400);
      await waitFor(() => expect(desktopHeader()).toHaveClass("top-3"));

      scrollTo(0);
      await waitFor(() => expect(desktopHeader()).toHaveClass("top-6"));
    });
  });
});
