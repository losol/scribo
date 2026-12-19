// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { hexKey, naiveCmyk, parseHex } from './colour.js';
import { imageInfo, profileChannels } from './image-info.js';
import { srgbProfile } from './srgb-profile.js';
import { identifier, xmpPacket } from './standard.js';
import { CMYK_JPEG, PNG, TALL_JPEG, WIDE_JPEG } from './testing/files.js';

describe('imageInfo', () => {
  it('reads a JPEG’s size and channels', () => {
    expect(imageInfo(WIDE_JPEG)).toEqual({ type: 'jpeg', width: 6, height: 4, channels: 3 });
    expect(imageInfo(TALL_JPEG)).toEqual({ type: 'jpeg', width: 4, height: 6, channels: 3 });
    expect(imageInfo(CMYK_JPEG)).toEqual({ type: 'jpeg', width: 6, height: 4, channels: 4 });
  });

  it('reads a PNG’s size', () => {
    expect(imageInfo(PNG)).toEqual({ type: 'png', width: 6, height: 4 });
  });

  it('knows nothing of other files, or of a JPEG cut short', () => {
    expect(imageInfo(new TextEncoder().encode('RIFF....WEBP'))).toBeUndefined();
    expect(imageInfo(new Uint8Array())).toBeUndefined();
    expect(imageInfo(WIDE_JPEG.subarray(0, 40))).toBeUndefined();
  });
});

describe('profileChannels', () => {
  it('reads a profile’s colour space from its header', () => {
    const profile = (space: string) => {
      const bytes = new Uint8Array(128);
      bytes.set(new TextEncoder().encode(space), 16);
      return bytes;
    };
    expect(profileChannels(profile('RGB '))).toBe(3);
    expect(profileChannels(profile('CMYK'))).toBe(4);
    expect(profileChannels(profile('GRAY'))).toBe(1);
    expect(profileChannels(profile('Lab '))).toBeUndefined();
  });
});

describe('colours', () => {
  it('reads a hex, short or long', () => {
    expect(parseHex('#fff')).toEqual([1, 1, 1]);
    expect(parseHex('#FF0000')).toEqual([1, 0, 0]);
    expect(parseHex('nothing')).toEqual([0, 0, 0]);
    expect(hexKey('#FFF')).toBe('#ffffff');
  });

  it('makes a grey black ink alone', () => {
    expect(naiveCmyk([0, 0, 0])).toEqual([0, 0, 0, 1]);
    expect(naiveCmyk([1, 1, 1])).toEqual([0, 0, 0, 0]);
    expect(naiveCmyk(parseHex('#808080'))).toEqual([0, 0, 0, 0.498]);
    expect(naiveCmyk([1, 0, 0])).toEqual([0, 1, 1, 0]);
  });
});

describe('the sRGB profile', () => {
  it('is an RGB profile, whole', () => {
    const profile = srgbProfile();
    expect(profile).toHaveLength(588);
    // A profile's first four bytes are its own length.
    expect(new DataView(profile.buffer).getUint32(0)).toBe(588);
    expect(profileChannels(profile)).toBe(3);
  });
});

describe('the standard’s parts', () => {
  it('makes the same identifier for the same text, 16 bytes of hex', () => {
    expect(identifier('Summer')).toMatch(/^[0-9a-f]{32}$/);
    expect(identifier('Summer')).toBe(identifier('Summer'));
    expect(identifier('Summer')).not.toBe(identifier('Winter'));
  });

  it('writes a title safely into the metadata', () => {
    const packet = xmpPacket({
      title: 'Fish & <chips>',
      created: new Date('2026-03-04T05:06:07.890Z'),
      id: identifier('x'),
      claim: false,
    });
    expect(packet).toContain('>Fish &amp; &lt;chips&gt;</rdf:li>');
    expect(packet).toContain('<xmp:ModifyDate>2026-03-04T05:06:07Z</xmp:ModifyDate>');
    expect(packet).toMatch(
      /<xmpMM:DocumentID>uuid:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}</
    );
    expect(packet).not.toContain('GTS_PDFXVersion');
  });
});
