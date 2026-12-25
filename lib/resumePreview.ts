/**
 * The picture of the resume that `/resume` shows first. The PDF viewer
 * needs a 1.6 MB engine before it can draw anything; the picture is a normal
 * optimized image, and the viewer opens on request.
 *
 * `app/resume/preview/[version]` draws it from the PDF at build time. The
 * resume's URL is fixed at build time too (`NEXT_PUBLIC_RESUME_URL`), so the
 * two can't drift apart. Server-only.
 */
import { createHash } from "node:crypto";

/** Twice the sheet's widest size on the page, for high-density screens. */
export const PREVIEW_WIDTH = 1720;

/** Names one resume at one size, so a cached picture is never the wrong one. */
export function previewVersion(resumeUrl: string): string {
  return createHash("sha256")
    .update(`${PREVIEW_WIDTH}:${resumeUrl}`)
    .digest("hex")
    .slice(0, 12);
}

export function resumePreviewPath(resumeUrl: string): string | null {
  return resumeUrl ? `/resume/preview/${previewVersion(resumeUrl)}` : null;
}
