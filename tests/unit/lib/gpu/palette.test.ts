import { describe, it, expect } from "vitest";
import { hexToRgb } from "@/lib/gpu/palette";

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
