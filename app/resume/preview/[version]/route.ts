import { renderFirstPage } from "@/lib/pdf";
import { encodePng } from "@/lib/png";
import { PREVIEW_WIDTH, previewVersion } from "@/lib/resumePreview";
import { envConfig } from "@/utils/envConfig";

// Drawn once, at build time (see lib/resumePreview.ts). No other version
// exists, so nothing is ever drawn on a request.
export const dynamic = "force-static";
export const dynamicParams = false;

/** A slow CDN may not hold up the build. */
const TIMEOUT_MS = 15_000;

export function generateStaticParams() {
  const { resumeUrl } = envConfig;
  return resumeUrl ? [{ version: previewVersion(resumeUrl) }] : [];
}

/** The resume's first page as a PNG. */
export async function GET() {
  try {
    const res = await fetch(envConfig.resumeUrl, {
      // Next's fetch cache outlives a build and would keep an old resume.
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`The resume answered ${res.status}`);
    const page = await renderFirstPage(
      new Uint8Array(await res.arrayBuffer()),
      PREVIEW_WIDTH
    );
    return new Response(encodePng(page), {
      headers: { "Content-Type": "image/png" },
    });
  } catch (error) {
    // The build goes on: without the picture, /resume opens the PDF viewer.
    console.error("[resume] no preview picture:", error);
    return new Response(null, { status: 404 });
  }
}
