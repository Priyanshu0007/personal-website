import { crc32, deflateSync } from "node:zlib";

export interface RgbImage {
  width: number;
  height: number;
  /** 8-bit RGB, row by row from the top left. */
  pixels: Uint8Array;
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

/**
 * A plain PNG of the pixels, with Node's own zlib. The image optimizer turns
 * it into a small AVIF or WebP for the visitor.
 */
export function encodePng({
  width,
  height,
  pixels,
}: RgbImage): Uint8Array<ArrayBuffer> {
  const stride = width * 3;
  if (pixels.length !== stride * height) {
    throw new Error(`${width}×${height} doesn't match ${pixels.length} pixels`);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // 8 bits per channel, RGB; no interlacing.
  header.set([8, 2, 0, 0, 0], 8);

  // Each row is led by its filter type, 0 for none.
  const rows = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    rows.set(
      pixels.subarray(y * stride, (y + 1) * stride),
      y * (stride + 1) + 1
    );
  }

  return new Uint8Array(
    Buffer.concat([
      SIGNATURE,
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(rows)),
      chunk("IEND", new Uint8Array(0)),
    ])
  );
}
