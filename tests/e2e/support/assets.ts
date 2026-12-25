/**
 * Binary assets the network fixture serves in place of remote files.
 */
import { buildPdf } from "@/tests/fixtures/pdf";

/** A 1×1 PNG, served for every optimized image (`/_next/image`). */
export const PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

export const RESUME_PDF_TEXT = "E2E Resume Fixture";
export const RESUME_PDF = buildPdf(RESUME_PDF_TEXT);
