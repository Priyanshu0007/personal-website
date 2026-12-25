import { describe, it, expect } from "vitest";
import { previewVersion, resumePreviewPath } from "@/lib/resumePreview";

const RESUME = "https://cdn.jsdelivr.net/gh/me/cdn@abc/resume.pdf";

describe("resumePreviewPath", () => {
  it("gives each resume its own URL, so an old picture is never reused", () => {
    const path = resumePreviewPath(RESUME);
    expect(path).toBe(`/resume/preview/${previewVersion(RESUME)}`);
    expect(path).toBe(resumePreviewPath(RESUME));
    expect(path).not.toBe(resumePreviewPath(RESUME.replace("abc", "def")));
  });

  it("is null without a resume", () => {
    expect(resumePreviewPath("")).toBeNull();
  });
});
