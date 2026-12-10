import { describe, it, expect } from "vitest";
import { IMAGE_BLUR_DATA_URL } from "@/utils/constants";

describe("utils/constants", () => {
  describe("IMAGE_BLUR_DATA_URL", () => {
    it("is a base64 PNG data URL usable as a next/image blurDataURL", () => {
      expect(IMAGE_BLUR_DATA_URL).toMatch(
        /^data:image\/png;base64,[A-Za-z0-9+/=]+$/
      );
    });

    it("decodes to a real PNG (valid signature)", () => {
      const base64 = IMAGE_BLUR_DATA_URL.split(",")[1] ?? "";
      const bytes = Buffer.from(base64, "base64");
      expect([...bytes.subarray(0, 8)]).toEqual([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
    });

    it("stays tiny so it can be inlined into HTML", () => {
      expect(IMAGE_BLUR_DATA_URL.length).toBeLessThan(200);
    });
  });
});
