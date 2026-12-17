import { randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";

/*
 * Photos for the tests (COURTAL-206), made here so that no picture of a person is in the repository: a plain
 * colour, or noise, which does not compress, for a photo over the API's 5 MB.
 */

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** A PNG of one colour, or of noise without one. */
export function png(width: number, height: number, colour?: [number, number, number]): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // 8 bits a channel, RGB.
  header.set([8, 2, 0, 0, 0], 8);
  const line = () =>
    Buffer.concat([
      Buffer.from([0]),
      colour ? Buffer.alloc(width * 3, Buffer.from(colour)) : randomBytes(width * 3),
    ]);
  const pixels = Buffer.concat(Array.from({ length: height }, line));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
