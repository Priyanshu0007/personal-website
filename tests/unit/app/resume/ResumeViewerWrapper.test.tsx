import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ResumeViewerWrapper from "@/app/resume/ResumeViewerWrapper";

// The real viewer boots the embedpdf WASM engine; that belongs to E2E.
vi.mock("@/app/resume/ResumeViewer", () => ({
  default: ({ resumeUrl }: { resumeUrl: string }) => (
    <div data-testid="resume-viewer">{resumeUrl}</div>
  ),
}));

describe("<ResumeViewerWrapper />", () => {
  it("lazily loads the PDF viewer and passes the resume URL through", async () => {
    render(<ResumeViewerWrapper resumeUrl="https://cdn.jsdelivr.net/cv.pdf" />);
    expect(await screen.findByTestId("resume-viewer")).toHaveTextContent(
      "https://cdn.jsdelivr.net/cv.pdf"
    );
  });
});
