/**
 * Integration: /projects/klame/privacy. Google reads this page before it lets
 * Klame ask people for access to their Drive, so what it has to say is tested.
 */
import { describe, it, expect } from "vitest";
import { screen } from "@testing-library/react";
import KlamePrivacyPage, { metadata } from "@/app/projects/klame/privacy/page";
import { getPersonalData } from "@/lib/data";
import { renderServerComponent } from "@/tests/helpers/render";

const personal = getPersonalData();

describe("/projects/klame/privacy", () => {
  it("exports SEO metadata with a canonical URL", () => {
    expect(metadata.title).toBe("Klame privacy policy");
    expect(metadata.alternates?.canonical).toBe("/projects/klame/privacy");
  });

  it("names the app and leads back to its page", async () => {
    await renderServerComponent(KlamePrivacyPage());

    expect(
      screen.getByRole("heading", { level: 1, name: "Klame privacy policy" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "About Klame" })).toHaveAttribute(
      "href",
      "/projects/klame"
    );
  });

  it("says which Google data is used, and promises the Limited Use rules", async () => {
    const { container } = await renderServerComponent(KlamePrivacyPage());

    expect(
      screen.getByRole("heading", { name: "How Klame uses your Google data" })
    ).toBeInTheDocument();
    expect(container).toHaveTextContent("drive.appdata");
    expect(container).toHaveTextContent("Limited Use requirements");
    expect(
      screen.getByRole("link", {
        name: "Google API Services User Data Policy",
      })
    ).toHaveAttribute(
      "href",
      "https://developers.google.com/terms/api-services-user-data-policy"
    );
  });

  it("owns up to the analytics on this website", async () => {
    const { container } = await renderServerComponent(KlamePrivacyPage());

    expect(container).toHaveTextContent("Google Analytics");
    expect(container).toHaveTextContent("Microsoft Clarity");
  });

  it("gives an address to write to", async () => {
    await renderServerComponent(KlamePrivacyPage());

    expect(screen.getByRole("link", { name: personal.email })).toHaveAttribute(
      "href",
      `mailto:${personal.email}`
    );
  });
});
