import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildPdf } from "@/tests/fixtures/pdf";

const RESUME = "https://cdn.test/resume.pdf";
const fetchMock = vi.fn<typeof fetch>();

/** `envConfig` reads the environment when it is imported. */
async function loadRoute(resumeUrl = RESUME) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_RESUME_URL", resumeUrl);
  return import("@/app/resume/preview/[version]/route");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /resume/preview/[version]", () => {
  it("is drawn at build time, for the current resume only", async () => {
    const route = await loadRoute();
    const { previewVersion } = await import("@/lib/resumePreview");

    expect(route.dynamic).toBe("force-static");
    expect(route.dynamicParams).toBe(false);
    expect(route.generateStaticParams()).toEqual([
      { version: previewVersion(RESUME) },
    ]);
  });

  it("builds nothing without a resume", async () => {
    const route = await loadRoute("");
    expect(route.generateStaticParams()).toEqual([]);
  });

  it("answers with the resume's first page as a PNG", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array(buildPdf("CV")))
    );
    const { GET } = await loadRoute();
    const res = await GET();

    expect(fetchMock).toHaveBeenCalledWith(RESUME, expect.anything());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    const body = Buffer.from(await res.arrayBuffer());
    expect(body.subarray(1, 4).toString()).toBe("PNG");
  });

  // Next's fetch cache outlives a build, so a resume replaced behind the
  // same URL would keep its old picture.
  it("downloads the PDF afresh on every build", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array(buildPdf("CV")))
    );
    const { GET } = await loadRoute();
    await GET();

    expect(fetchMock.mock.calls[0]?.[1]?.cache).toBe("no-store");
  });

  // The page then opens the PDF viewer instead; the build must not fail.
  it.each([
    ["the PDF is missing", () => new Response("", { status: 404 })],
    ["the file isn't a PDF", () => new Response("<html></html>")],
  ])("answers 404 and says why when %s", async (_label, respond) => {
    fetchMock.mockResolvedValueOnce(respond());
    const { GET } = await loadRoute();

    expect((await GET()).status).toBe(404);
    expect(console.error).toHaveBeenCalled();
  });

  it("answers 404 when the CDN can't be reached", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const { GET } = await loadRoute();
    expect((await GET()).status).toBe(404);
  });
});
