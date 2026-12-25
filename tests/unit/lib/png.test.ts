import { crc32, inflateSync } from "node:zlib";
import { describe, it, expect } from "vitest";
import { encodePng } from "@/lib/png";

/** Splits a PNG into its chunks, checking each checksum on the way. */
function chunks(png: Uint8Array) {
  const bytes = Buffer.from(png);
  expect(bytes.subarray(0, 8).toString("latin1")).toBe("\x89PNG\r\n\x1a\n");
  const found: { type: string; data: Buffer }[] = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const body = bytes.subarray(at + 4, at + 8 + length);
    expect(bytes.readUInt32BE(at + 8 + length)).toBe(crc32(body));
    found.push({
      type: body.subarray(0, 4).toString("latin1"),
      data: body.subarray(4),
    });
    at += 12 + length;
  }
  return found;
}

describe("encodePng", () => {
  it("writes the pixels, row by row, as 8-bit RGB", () => {
    const pixels = Uint8Array.from([
      255, 0, 0, /**/ 0, 255, 0, /* second row */ 0, 0, 255, /**/ 9, 8, 7,
    ]);
    const [header, data, end] = chunks(
      encodePng({ width: 2, height: 2, pixels })
    );

    expect(header?.type).toBe("IHDR");
    expect(header?.data.readUInt32BE(0)).toBe(2);
    expect(header?.data.readUInt32BE(4)).toBe(2);
    // 8 bits per channel, RGB, no interlacing.
    expect([...header!.data.subarray(8)]).toEqual([8, 2, 0, 0, 0]);

    expect(data?.type).toBe("IDAT");
    // Every row starts with its filter type (0: none).
    expect([...inflateSync(data!.data)]).toEqual([
      0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 9, 8, 7,
    ]);
    expect(end).toMatchObject({ type: "IEND" });
  });

  it("refuses pixels that don't match the size", () => {
    expect(() =>
      encodePng({ width: 2, height: 2, pixels: new Uint8Array(3) })
    ).toThrow(/pixels/);
  });
});
