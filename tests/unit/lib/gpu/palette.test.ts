import { describe, it, expect } from "vitest";
import { cssColorToRgb, hexToRgb } from "@/lib/gpu/palette";

describe("hexToRgb", () => {
  it("reads six- and three-digit hex", () => {
    expect(hexToRgb("#2e3bff")).toEqual([46 / 255, 59 / 255, 1]);
    expect(hexToRgb(" #fff ")).toEqual([1, 1, 1]);
  });

  it("falls back to glacier blue for anything else", () => {
    expect(hexToRgb("")).toEqual([0.8, 0.86, 0.9]);
    expect(hexToRgb("rgb(1, 2, 3)")).toEqual([0.8, 0.86, 0.9]);
  });
});

describe("cssColorToRgb", () => {
  it("reads computed rgb() and rgba() colours", () => {
    expect(cssColorToRgb("rgb(255, 0, 51)")).toEqual([1, 0, 51 / 255]);
    expect(cssColorToRgb("rgba(0, 255, 0, 0.5)")).toEqual([0, 1, 0]);
    expect(cssColorToRgb("rgb(0 0 255)")).toEqual([0, 0, 1]);
  });

  it("reads hex, and gives up on anything else", () => {
    expect(cssColorToRgb("#fff")).toEqual([1, 1, 1]);
    expect(cssColorToRgb("color(srgb 1 0 0)")).toBeNull();
    expect(cssColorToRgb("")).toBeNull();
  });
});
