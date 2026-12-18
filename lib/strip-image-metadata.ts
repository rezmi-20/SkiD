// Strip EXIF/GPS and other metadata segments from uploaded images before
// they are stored publicly. Profile/community photos otherwise leak camera
// and location metadata. Only container segments are removed; pixel data is
// copied verbatim, and any parse failure returns the original bytes.

export function stripImageMetadata(bytes: Buffer, mime: string): Buffer {
  try {
    if (mime === "image/jpeg") return stripJpeg(bytes);
    if (mime === "image/png") return stripPng(bytes);
    if (mime === "image/webp") return stripWebp(bytes);
    return bytes;
  } catch {
    return bytes;
  }
}

function stripJpeg(bytes: Buffer): Buffer {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const out: Buffer[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    // Start of scan: the rest is entropy-coded data, copy it all.
    if (marker === 0xda) {
      out.push(bytes.subarray(offset));
      return Buffer.concat(out);
    }
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > bytes.length) break;
    const isAppSegment = marker >= 0xe0 && marker <= 0xef;
    const isComment = marker === 0xfe;
    // Keep JFIF APP0 (needed by some decoders); drop EXIF/XMP/ICC APPn + COM.
    if ((!isAppSegment || marker === 0xe0) && !isComment) {
      out.push(bytes.subarray(offset, offset + 2 + length));
    }
    offset += 2 + length;
  }
  return bytes;
}

const PNG_DROP_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function stripPng(bytes: Buffer): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(signature)) return bytes;
  const out: Buffer[] = [bytes.subarray(0, 8)];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.subarray(offset + 4, offset + 8).toString("ascii");
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > bytes.length) return bytes;
    if (!PNG_DROP_CHUNKS.has(type)) out.push(bytes.subarray(offset, chunkEnd));
    offset = chunkEnd;
    if (type === "IEND") break;
  }
  return Buffer.concat(out);
}

function stripWebp(bytes: Buffer): Buffer {
  if (
    bytes.length < 12 ||
    bytes.subarray(0, 4).toString("ascii") !== "RIFF" ||
    bytes.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    return bytes;
  }
  const out: Buffer[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = bytes.subarray(offset, offset + 4).toString("ascii");
    const length = bytes.readUInt32LE(offset + 4);
    const chunkEnd = offset + 8 + length + (length % 2);
    if (chunkEnd > bytes.length) return bytes;
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = Buffer.from(bytes.subarray(offset, chunkEnd));
      // Clear EXIF/XMP feature flags in the VP8X header if present.
      if (type === "VP8X" && chunk.length > 8) chunk[8] &= ~(0x08 | 0x04);
      out.push(chunk);
    }
    offset = chunkEnd;
  }
  const body = Buffer.concat(out);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(body.length + 4, 4);
  header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, body]);
}
