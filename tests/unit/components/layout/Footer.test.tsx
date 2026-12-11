import { describe, it, expect, vi, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import Footer from "@/components/layout/Footer";
import { AnalyticsEvents } from "@/lib/analytics";
import { trackUserAction } from "@/tests/mocks/analytics";
import { renderWithUser } from "@/tests/helpers/render";

vi.mock("@/lib/analytics", () => import("@/tests/mocks/analytics"));

const socials = {
  github: "https://github.com/test",
  linkedin: "https://linkedin.com/in/test",
  medium: "https://medium.com/@test",
  devto: "https://dev.to/test",
};

const renderFooter = () =>
  renderWithUser(<Footer name="Test Person" socials={socials} />);

afterEach(() => {
  vi.useRealTimers();
});

describe("<Footer />", () => {
  it("renders inside a contentinfo landmark", () => {
    renderFooter();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });

  it("links the name back home", () => {
    renderFooter();
    expect(
      screen.getByRole("link", { name: "Home - Test Person" })
    ).toHaveAttribute("href", "/");
  });

  describe("quick links", () => {
    it.each([
      ["Home", "/"],
      ["Projects", "/projects"],
      ["Uses", "/uses"],
    ])("links %s to %s and tracks FOOTER_LINK_CLICK", async (label, href) => {
      const { user } = renderFooter();
      const link = screen.getByRole("link", { name: label });
      expect(link).toHaveAttribute("href", href);

      await user.click(link);

      expect(trackUserAction).toHaveBeenCalledWith(
        AnalyticsEvents.FOOTER_LINK_CLICK,
        {
          link_name: label,
          destination: href,
        }
      );
    });
  });

  describe("social links", () => {
    it.each([
      ["Visit GitHub Profile", socials.github, "github", "footer-github"],
      [
        "Visit LinkedIn Profile",
        socials.linkedin,
        "linkedin",
        "footer-linkedin",
      ],
      ["Visit Medium Profile", socials.medium, "medium", "footer-medium"],
      ["Visit Dev.to Profile", socials.devto, "devto", "footer-devto"],
    ])(
      "%s opens safely in a new tab and is tracked",
      async (name, href, platform, id) => {
        const { user } = renderFooter();
        const link = screen.getByRole("link", { name });

        expect(link).toHaveAttribute("href", href);
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        expect(link).toHaveAttribute("id", id);

        await user.click(link);
        expect(trackUserAction).toHaveBeenCalledWith(
          AnalyticsEvents.SOCIAL_LINK_CLICK,
          {
            platform,
            location: "footer",
          }
        );
      }
    );

    it("hides the decorative SVG icons from screen readers", () => {
      renderFooter();
      for (const svg of document.querySelectorAll("footer svg")) {
        expect(svg).toHaveAttribute("aria-hidden", "true");
      }
    });
  });

  it("shows a copyright line with the current year", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2031-05-05T00:00:00Z"));
    renderFooter();
    expect(
      screen.getByText("© 2031 Test Person. All rights reserved.")
    ).toBeInTheDocument();
  });

  it("credits the stack", () => {
    renderFooter();
    expect(
      screen.getByText("Built with Next.js & TypeGPU")
    ).toBeInTheDocument();
  });

  it("links every navigation entry it is given", () => {
    renderWithUser(
      <Footer
        name="Test Person"
        socials={socials}
        navigation={[{ label: "Writing", href: "/blogs" }]}
        location="Somewhere"
      />
    );
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(screen.getAllByRole("link", { name: "Writing" })[0]).toHaveAttribute(
      "href",
      "/blogs"
    );
    expect(nav).toBeInTheDocument();
    expect(screen.getByText("Based in Somewhere")).toBeInTheDocument();
  });

  it("hides the giant wordmark from assistive tech", () => {
    renderFooter();
    const wordmark = document.querySelector(".wordmark");
    expect(wordmark).toHaveAttribute("aria-hidden", "true");
    expect(wordmark).toHaveTextContent("test");
  });
});
