import { describe, it, expect } from "vitest";
import { renderFirstPage } from "@/lib/pdf";
import { buildPdf } from "@/tests/fixtures/pdf";

const WIDTH = 860;

describe("renderFirstPage", () => {
  it("draws the page on white, scaled to the asked width", async () => {
    // A US Letter page (612×792pt) with one line of text near the top.
    const page = await renderFirstPage(buildPdf("Resume"), WIDTH);

    expect(page.width).toBe(WIDTH);
    expect(page.height).toBe(Math.round((WIDTH * 792) / 612));
    expect(page.pixels).toHaveLength(page.width * page.height * 3);
    expect([...page.pixels.subarray(0, 3)]).toEqual([255, 255, 255]);

    const scale = WIDTH / 612;
    const darkIn = (fromPt: number, toPt: number) => {
      const row = page.width * 3;
      return page.pixels
        .subarray(
          Math.floor(fromPt * scale) * row,
          Math.floor(toPt * scale) * row
        )
        .some((value) => value < 60);
    };
    // The text sits on a baseline 72pt from the top.
    expect(darkIn(45, 80)).toBe(true);
    expect(darkIn(100, 792)).toBe(false);
  });

  it("refuses a file that isn't a PDF", async () => {
    await expect(
      renderFirstPage(new TextEncoder().encode("<html>404</html>"), WIDTH)
    ).rejects.toThrow(/PDF/);
  });
});
