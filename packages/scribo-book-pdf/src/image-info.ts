// What a picture file is, read from its first bytes: enough to embed it the
// right way and to warn about one that will not print as meant.

export interface ImageInfo {
  type: 'jpeg' | 'png';
  /** Pixels as stored, before any EXIF orientation. */
  width: number;
  height: number;
  /** JPEG only: 1 is grey, 3 is RGB (as YCbCr), 4 is CMYK. */
  channels?: number;
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The kind and size of a JPEG or a PNG; undefined for anything else. */
export function imageInfo(bytes: Uint8Array): ImageInfo | undefined {
  if (PNG.every((byte, index) => bytes[index] === byte)) return pngInfo(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpegInfo(bytes);
  return undefined;
}

const be16 = (bytes: Uint8Array, at: number) => ((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0);

function pngInfo(bytes: Uint8Array): ImageInfo | undefined {
  // The header chunk comes first: its length and name, then width and height.
  if (bytes.length < 24) return undefined;
  const be32 = (at: number) => be16(bytes, at) * 0x10000 + be16(bytes, at + 2);
  return { type: 'png', width: be32(16), height: be32(20) };
}

function jpegInfo(bytes: Uint8Array): ImageInfo | undefined {
  let at = 2;
  while (at + 3 < bytes.length) {
    if (bytes[at] !== 0xff) return undefined;
    const marker = bytes[at + 1] ?? 0;
    // Fill bytes, and markers that stand alone.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    const length = be16(bytes, at + 2);
    const frame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (frame) {
      if (at + 9 >= bytes.length) return undefined;
      return {
        type: 'jpeg',
        height: be16(bytes, at + 5),
        width: be16(bytes, at + 7),
        channels: bytes[at + 9] ?? 3,
      };
    }
    if (length < 2) return undefined;
    at += 2 + length;
  }
  return undefined;
}

/** The colour space of an ICC profile: how many channels it describes. */
export function profileChannels(profile: Uint8Array): 1 | 3 | 4 | undefined {
  const space = String.fromCharCode(...profile.subarray(16, 20));
  if (space === 'RGB ') return 3;
  if (space === 'CMYK') return 4;
  if (space === 'GRAY') return 1;
  return undefined;
}
