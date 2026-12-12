import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import OpenSource, {
  OPEN_SOURCE_ENDPOINT,
} from "@/components/landing/OpenSource";
import { renderWithUser } from "@/tests/helpers/render";
import landing from "@/data/landing.json";
import type { LandingData, OpenSourceStats } from "@/types";

const data = (landing as LandingData).openSource;

const STATS: OpenSourceStats = {
  login: "someone",
  mergedPrs: 12,
  openedPrs: 30,
  repos: [
    { repo: "acme/widgets", merged: 8 },
    { repo: "other/lib", merged: 4 },
  ],
  recent: [
    {
      title: "fix: stop the flicker",
      repo: "acme/widgets",
      url: "https://github.com/acme/widgets/pull/9",
      mergedAt: "2026-05-04T12:00:00Z",
    },
  ],
  timeline: [
    {
      repo: "other/lib",
      openedAt: "2026-02-01T00:00:00Z",
      mergedAt: "2026-02-10T00:00:00Z",
    },
    {
      repo: "acme/widgets",
      openedAt: "2026-05-01T00:00:00Z",
      mergedAt: "2026-05-04T12:00:00Z",
    },
  ],
  asOf: "2026-06-01T00:00:00Z",
};

function stubApi(response: () => Response | Promise<Response>) {
  const fetchMock = vi.fn(async () => response());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const renderSection = () =>
  render(<OpenSource data={data} githubUrl="https://github.com/someone" />);

describe("<OpenSource />", () => {
  it("shows the copy and a busy skeleton while the API answers", () => {
    stubApi(() => new Promise<Response>(() => {}));
    renderSection();

    expect(
      screen.getByRole("heading", { level: 2, name: data.heading })
    ).toBeInTheDocument();
    expect(screen.getByText(data.subheading)).toBeInTheDocument();
    expect(document.getElementById("open-source")).toHaveAttribute(
      "aria-busy",
      "true"
    );
    expect(screen.getAllByText("Loading")).toHaveLength(3);
    expect(document.getElementById("open-source-profile")).toHaveAttribute(
      "href",
      "https://github.com/someone"
    );
  });

  it("reads the numbers from the API route and renders them", async () => {
    const fetchMock = stubApi(() => Response.json(STATS));
    renderSection();

    const pr = await screen.findByRole("link", {
      name: /fix: stop the flicker/,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      OPEN_SOURCE_ENDPOINT,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(pr).toHaveAttribute(
      "href",
      "https://github.com/acme/widgets/pull/9"
    );
    expect(pr).toHaveAttribute("target", "_blank");
    expect(within(pr).getByText(/May 4, 2026/)).toBeInTheDocument();

    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^acme\/widgets8\s*merged$/ })
    ).toHaveAttribute("href", "https://github.com/acme/widgets");
    expect(document.getElementById("open-source")).toHaveAttribute(
      "aria-busy",
      "false"
    );
  });

  it("finds a merge on the graph when it is pointed at in the list", async () => {
    stubApi(() => Response.json(STATS));
    const { user } = renderWithUser(
      <OpenSource data={data} githubUrl="https://github.com/someone" />
    );

    const pr = await screen.findByRole("link", {
      name: /fix: stop the flicker/,
    });
    expect(screen.getByText(data.graphHint)).toBeInTheDocument();
    const lane = screen
      .getByRole("link", { name: /^acme\/widgets8\s*merged$/ })
      .closest("li");

    await user.hover(pr);
    expect(lane).toHaveAttribute("data-lit");
    await user.unhover(pr);
    expect(lane).not.toHaveAttribute("data-lit");
  });

  it("says GitHub didn't answer when the route fails", async () => {
    stubApi(() =>
      Response.json({ error: "GitHub could not be reached" }, { status: 502 })
    );
    renderSection();

    expect(await screen.findByRole("status")).toHaveTextContent(
      "GitHub didn't answer just now."
    );
    expect(screen.queryByText("Merged into")).toBeNull();
    expect(screen.queryByRole("definition")).toBeNull();
  });

  it("treats an unexpected body as a failure", async () => {
    stubApi(() => Response.json({ hello: "world" }));
    renderSection();
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });
});
