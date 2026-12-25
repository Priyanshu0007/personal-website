import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import ResumeViewerWrapper from "@/app/resume/ResumeViewerWrapper";
import { renderWithUser } from "@/tests/helpers/render";

// The real viewer boots the embedpdf WASM engine; that belongs to E2E.
vi.mock("@/app/resume/ResumeViewer", () => ({
  default: ({ resumeUrl }: { resumeUrl: string }) => (
    <div data-testid="resume-viewer">{resumeUrl}</div>
  ),
}));

const RESUME = "https://cdn.jsdelivr.net/cv.pdf";
const PREVIEW = "/resume/preview/abc";

const picture = () => screen.queryByRole("img", { name: /resume/i });
const openButton = () => screen.queryByRole("button", { name: /PDF viewer/ });

describe("<ResumeViewerWrapper />", () => {
  it("shows the resume as a picture, without starting the PDF engine", () => {
    renderWithUser(
      <ResumeViewerWrapper resumeUrl={RESUME} previewSrc={PREVIEW} />
    );
    expect(picture()).toHaveAttribute("src", PREVIEW);
    expect(screen.queryByTestId("resume-viewer")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("opens the PDF viewer on request and moves focus to it", async () => {
    const { user } = renderWithUser(
      <ResumeViewerWrapper resumeUrl={RESUME} previewSrc={PREVIEW} />
    );
    await user.click(screen.getByRole("button", { name: /PDF viewer/ }));

    const viewer = await screen.findByTestId("resume-viewer");
    expect(viewer).toHaveTextContent(RESUME);
    expect(picture()).not.toBeInTheDocument();
    expect(openButton()).not.toBeInTheDocument();
    expect(document.body).not.toHaveFocus();
    expect(document.activeElement).toContainElement(viewer);
  });

  it("falls back to the viewer when the picture can't be loaded", async () => {
    renderWithUser(
      <ResumeViewerWrapper resumeUrl={RESUME} previewSrc={PREVIEW} />
    );
    // No user gesture fires an image's error event.
    fireEvent.error(picture()!);

    expect(await screen.findByTestId("resume-viewer")).toHaveTextContent(
      RESUME
    );
    // Nobody asked for the viewer, so focus stays where it was.
    expect(document.body).toHaveFocus();
  });

  it("goes straight to the viewer when there is no picture", async () => {
    renderWithUser(
      <ResumeViewerWrapper resumeUrl={RESUME} previewSrc={null} />
    );
    expect(await screen.findByTestId("resume-viewer")).toHaveTextContent(
      RESUME
    );
    expect(openButton()).not.toBeInTheDocument();
  });
});
