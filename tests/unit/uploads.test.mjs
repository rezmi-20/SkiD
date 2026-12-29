import { test } from "node:test";
import assert from "node:assert/strict";

const { stripImageMetadata } = await import("../../lib/strip-image-metadata.ts");

function jpegSegment(marker, payload) {
  const len = payload.length + 2;
  return Buffer.concat([
    Buffer.from([0xff, marker, (len >> 8) & 0xff, len & 0xff]),
    payload,
  ]);
}
function makeJpeg() {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]), // SOI
    jpegSegment(0xe0, Buffer.from("JFIF\0")), // APP0 kept
    jpegSegment(0xe1, Buffer.from("Exif\0\0GPS-SECRET-LOCATION")), // APP1 EXIF dropped
    jpegSegment(0xfe, Buffer.from("comment with phone number")), // COM dropped
    jpegSegment(0xdb, Buffer.from([0, 1, 2, 3])), // DQT kept
    Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0]), // SOS
    Buffer.from([0x11, 0x22, 0xff, 0xd9]), // scan data + EOI
  ]);
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, "ascii"), data, Buffer.alloc(4)]);
}
function makePng() {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", Buffer.alloc(13)),
    pngChunk("tEXt", Buffer.from("GPS\0SECRET")),
    pngChunk("eXIf", Buffer.from("EXIFSECRET")),
    pngChunk("IDAT", Buffer.from([1, 2, 3])),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

test("uploads: JPEG EXIF/GPS and comments are stripped, image data kept", () => {
  const out = stripImageMetadata(makeJpeg(), "image/jpeg");
  assert.equal(out.includes("GPS-SECRET"), false);
  assert.equal(out.includes("phone number"), false);
  assert.equal(out.includes("JFIF"), true);
  assert.equal(out[0], 0xff);
  assert.equal(out[out.length - 1], 0xd9);
});

test("uploads: PNG text/EXIF chunks are stripped, IDAT kept", () => {
  const out = stripImageMetadata(makePng(), "image/png");
  assert.equal(out.includes("SECRET"), false);
  assert.equal(out.includes("IDAT"), true);
  assert.equal(out.includes("IEND"), true);
});

test("uploads: WebP EXIF chunk is stripped", () => {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32LE(data.length);
    return Buffer.concat([Buffer.from(type, "ascii"), len, data,
      data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)]);
  };
  const body = Buffer.concat([
    Buffer.from("WEBP", "ascii"),
    chunk("VP8 ", Buffer.from([1, 2, 3, 4])),
    chunk("EXIF", Buffer.from("GPSSECRET")),
  ]);
  const riff = Buffer.alloc(8);
  riff.write("RIFF", 0, "ascii");
  riff.writeUInt32LE(body.length, 4);
  const out = stripImageMetadata(Buffer.concat([riff, body]), "image/webp");
  assert.equal(out.includes("GPSSECRET"), false);
  assert.equal(out.includes("VP8 "), true);
});

test("uploads: unknown types and corrupt bytes pass through unchanged", () => {
  const gif = Buffer.from("GIF89a....");
  assert.equal(stripImageMetadata(gif, "image/gif"), gif);
  const junk = Buffer.from([1, 2, 3]);
  assert.equal(stripImageMetadata(junk, "image/jpeg"), junk);
  assert.equal(stripImageMetadata(junk, "image/png"), junk);
});
