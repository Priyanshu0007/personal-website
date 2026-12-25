import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { init } from "@embedpdf/pdfium";
import type { RgbImage } from "@/lib/png";

/** FPDF_RenderPageBitmap flags: draw annotations, and bytes as R, G, B. */
const FPDF_ANNOT = 0x01;
const FPDF_REVERSE_BYTE_ORDER = 0x10;
const WHITE = 0xffffffff;

const WASM_FILE = join(
  process.cwd(),
  "node_modules/@embedpdf/pdfium/dist/pdfium.wasm"
);

/**
 * Draws a PDF's first page, `width` pixels wide, with pdfium: the engine the
 * viewer on `/resume` runs in the browser. Server-only.
 */
export async function renderFirstPage(
  pdf: Uint8Array,
  width: number
): Promise<RgbImage> {
  const wasm = await readFile(WASM_FILE);
  // The package's types lean on `@types/emscripten`, which isn't installed.
  const engine = await init({ wasmBinary: wasm } as Parameters<typeof init>[0]);
  const memory = engine.pdfium as unknown as { HEAPU8: Uint8Array };
  engine.PDFiumExt_Init();

  // Everything below lives in the engine's own memory, which goes away with
  // it when this function returns: nothing to free by hand.
  const file = engine.pdfium.wasmExports.malloc(pdf.length);
  memory.HEAPU8.set(pdf, file);
  const document = engine.FPDF_LoadMemDocument(file, pdf.length, "");
  const page = document ? engine.FPDF_LoadPage(document, 0) : 0;
  if (!page) throw new Error("Not a PDF pdfium can open");

  const height = Math.round(
    (width * engine.FPDF_GetPageHeightF(page)) / engine.FPDF_GetPageWidthF(page)
  );
  const bitmap = engine.FPDFBitmap_Create(width, height, 0);
  if (!bitmap) throw new Error(`No room for a ${width}×${height} page`);
  engine.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, WHITE);
  engine.FPDF_RenderPageBitmap(
    bitmap,
    page,
    0,
    0,
    width,
    height,
    0,
    FPDF_ANNOT | FPDF_REVERSE_BYTE_ORDER
  );

  const start = engine.FPDFBitmap_GetBuffer(bitmap);
  const stride = engine.FPDFBitmap_GetStride(bitmap);
  // Read last: the memory moves when it grows.
  const rgba = memory.HEAPU8;
  const pixels = new Uint8Array(width * height * 3);
  for (let y = 0, out = 0; y < height; y += 1) {
    for (let at = start + y * stride, x = 0; x < width; x += 1, at += 4) {
      pixels[out++] = rgba[at]!;
      pixels[out++] = rgba[at + 1]!;
      pixels[out++] = rgba[at + 2]!;
    }
  }
  return { width, height, pixels };
}
