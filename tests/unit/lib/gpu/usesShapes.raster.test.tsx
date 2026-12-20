/**
 * rasterSvg: the browser-only half of lib/gpu/usesShapes. jsdom has no 2D
 * canvas, so the context is a fake that records what is drawn.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { rasterSvg } from "@/lib/gpu/usesShapes";

function icon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "lucide lucide-wrench");
  svg.setAttribute("stroke", "currentColor");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M2 2 L22 22");
  svg.append(path);
  return svg;
}

/** A 2D context whose pixels are opaque only in the first `lit` pixels. */
function fakeContext(size: number, lit: number) {
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < lit; i++) rgba[i * 4 + 3] = 255;
  return {
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: rgba })),
  };
}

// jsdom has no HTMLImageElement.decode; each test says how decoding goes.
const decode = vi.fn(async () => {});

/** getContext's overloads end on WebGPU's, so stub it untyped. */
const stubContext = (context: object | null) =>
  vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as never);

beforeEach(() => {
  Object.defineProperty(HTMLImageElement.prototype, "decode", {
    value: decode,
    configurable: true,
  });
});

afterEach(() => {
  Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
});

describe("rasterSvg", () => {
  it("turns the icon into its alpha mask, one byte per pixel", async () => {
    const context = fakeContext(8, 3);
    const getContext = stubContext(context);

    const mask = await rasterSvg(icon(), 8);

    expect(mask).toBeInstanceOf(Uint8ClampedArray);
    expect(mask).toHaveLength(64);
    expect(Array.from(mask.slice(0, 4))).toEqual([255, 255, 255, 0]);
    expect(mask.reduce((sum, a) => sum + a, 0)).toBe(3 * 255);
    // Read back often, so the browser keeps the canvas on the CPU.
    expect(getContext).toHaveBeenCalledWith("2d", { willReadFrequently: true });
    expect(context.getImageData).toHaveBeenCalledWith(0, 0, 8, 8);
  });

  it("draws a white, thicker-stroked copy inset from the edges", async () => {
    const context = fakeContext(100, 0);
    stubContext(context);
    const svg = icon();

    await rasterSvg(svg, 100);

    const [image, x, y, w, h] = context.drawImage.mock.calls[0] as [
      HTMLImageElement,
      number,
      number,
      number,
      number,
    ];
    expect([x, y, w, h]).toEqual([6, 6, 88, 88]);
    const markup = decodeURIComponent(
      image.src.replace("data:image/svg+xml;charset=utf-8,", "")
    );
    expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(markup).toContain('width="100"');
    expect(markup).toContain('stroke="#fff"');
    expect(markup).toContain('stroke-width="2.6"');
    expect(markup).toContain('d="M2 2 L22 22"');
    expect(markup).not.toContain("class=");
    // The icon on the page is left as it was.
    expect(svg.getAttribute("class")).toBe("lucide lucide-wrench");
    expect(svg.getAttribute("stroke")).toBe("currentColor");
  });

  it("fails loudly when the browser has no 2D canvas", async () => {
    stubContext(null);
    await expect(rasterSvg(icon(), 8)).rejects.toThrow("2D canvas unavailable");
  });

  it("passes on an image that fails to decode", async () => {
    decode.mockRejectedValueOnce(new Error("EncodingError"));
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
    await expect(rasterSvg(icon(), 8)).rejects.toThrow("EncodingError");
    expect(getContext).not.toHaveBeenCalled();
  });
});
