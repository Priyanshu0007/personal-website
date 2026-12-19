/**
 * Unit: GET /api/open-source when the site has no GitHub profile to read.
 * The GitHub rules themselves are covered in tests/integration/api.
 */
import { describe, it, expect, vi } from "vitest";
import { readJson } from "@/tests/helpers/http";

const personal = vi.hoisted(() => ({ github: "" }));

vi.mock("@/lib/data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/data")>();
  return {
    ...actual,
    getPersonalData: () => {
      const data = actual.getPersonalData();
      return { ...data, socials: { ...data.socials, github: personal.github } };
    },
  };
});

describe("GET /api/open-source without a GitHub profile", () => {
  it.each([
    ["no profile URL", ""],
    ["a URL that isn't a GitHub profile", "https://example.com/someone"],
  ])("answers 500 and never calls GitHub for %s", async (_, github) => {
    personal.github = github;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { GET } = await import("@/app/api/open-source/route");

    const response = await GET();
    expect(response.status).toBe(500);
    await expect(readJson(response)).resolves.toEqual({
      error: "No GitHub profile is configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
