import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, act, waitFor } from "@testing-library/react";
import ResumeActions from "@/app/resume/ResumeActions";
import { renderWithUser } from "@/tests/helpers/render";

const RESUME = "https://cdn.jsdelivr.net/gh/me/resume.pdf";
const fetchMock = vi.fn<typeof fetch>();

let createObjectURL: ReturnType<typeof vi.fn>;
let revokeObjectURL: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  createObjectURL = vi.fn(() => "blob:http://localhost/resume");
  revokeObjectURL = vi.fn();
  Object.assign(window.URL, { createObjectURL, revokeObjectURL });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("<ResumeActions />", () => {
  it("renders nothing when no resume URL is configured", () => {
    const { container } = renderWithUser(<ResumeActions resumeUrl="" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a download link to the resume and a copy button", () => {
    renderWithUser(<ResumeActions resumeUrl={RESUME} />);
    expect(
      screen.getByRole("link", { name: /Download Resume/ })
    ).toHaveAttribute("href", RESUME);
    expect(
      screen.getByRole("button", { name: /Copy Link/ })
    ).toBeInTheDocument();
  });

  describe("copy link", () => {
    it("copies the resume URL to the clipboard", async () => {
      const { user } = renderWithUser(<ResumeActions resumeUrl={RESUME} />);
      await user.click(screen.getByRole("button", { name: /Copy Link/ }));
      await expect(navigator.clipboard.readText()).resolves.toBe(RESUME);
    });

    it("confirms with 'Copied!' and reverts after 2 seconds", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        const { user } = renderWithUser(<ResumeActions resumeUrl={RESUME} />);
        await user.click(screen.getByRole("button", { name: /Copy Link/ }));

        expect(
          await screen.findByRole("button", { name: /Copied!/ })
        ).toBeInTheDocument();

        act(() => {
          vi.advanceTimersByTime(2000);
        });
        expect(
          screen.getByRole("button", { name: /Copy Link/ })
        ).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it("logs and stays on 'Copy Link' when the clipboard is unavailable", async () => {
      const { user } = renderWithUser(<ResumeActions resumeUrl={RESUME} />);
      vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
        new Error("denied")
      );

      await user.click(screen.getByRole("button", { name: /Copy Link/ }));

      await waitFor(() =>
        expect(console.error).toHaveBeenCalledWith(
          "Failed to copy!",
          expect.any(Error)
        )
      );
      expect(
        screen.getByRole("button", { name: /Copy Link/ })
      ).toBeInTheDocument();
    });
  });

  describe("download", () => {
    it("downloads the PDF through a blob URL with a friendly filename", async () => {
      fetchMock.mockResolvedValueOnce(
        new Response("%PDF-1.7", { status: 200 })
      );
      const clicked: HTMLAnchorElement[] = [];
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(function (this: HTMLAnchorElement) {
          clicked.push(this);
        });

      const { user } = renderWithUser(<ResumeActions resumeUrl={RESUME} />);
      await user.click(screen.getByRole("link", { name: /Download Resume/ }));

      await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
      expect(fetchMock).toHaveBeenCalledWith(RESUME);
      // jsdom and Node each have their own Blob class, so check the shape.
      const blob = createObjectURL.mock.calls[0]?.[0] as Blob;
      expect(blob.size).toBe("%PDF-1.7".length);
      expect(clicked[0]?.href).toBe("blob:http://localhost/resume");
      expect(clicked[0]?.download).toBe("Priyanshu_Gupta_Resume.pdf");
      expect(revokeObjectURL).toHaveBeenCalledWith(
        "blob:http://localhost/resume"
      );
      // The temporary anchor is cleaned up.
      expect(document.querySelectorAll("a[download]")).toHaveLength(0);
    });

    it("prevents the default navigation of the visible link", async () => {
      fetchMock.mockResolvedValueOnce(new Response("%PDF-1.7"));
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
        () => {}
      );
      renderWithUser(<ResumeActions resumeUrl={RESUME} />);

      const link = screen.getByRole("link", { name: /Download Resume/ });
      const event = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        link.dispatchEvent(event);
      });

      expect(event.defaultPrevented).toBe(true);
    });

    it.each([
      [
        "the response is not OK",
        () =>
          fetchMock.mockResolvedValueOnce(new Response("", { status: 403 })),
      ],
      [
        "fetch rejects (CORS/network)",
        () => fetchMock.mockRejectedValueOnce(new TypeError("CORS")),
      ],
    ])("falls back to opening a new tab when %s", async (_label, arrange) => {
      arrange();
      const open = vi.spyOn(window, "open").mockImplementation(() => null);
      const { user } = renderWithUser(<ResumeActions resumeUrl={RESUME} />);

      await user.click(screen.getByRole("link", { name: /Download Resume/ }));

      await waitFor(() => expect(open).toHaveBeenCalledWith(RESUME, "_blank"));
      expect(createObjectURL).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalled();
    });
  });
});
