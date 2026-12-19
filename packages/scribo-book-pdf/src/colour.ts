// Colours: a theme's sRGB hex as the numbers a PDF takes, in RGB or in CMYK.

/** Cyan, magenta, yellow and black, each 0–1. */
export type Cmyk = readonly [number, number, number, number];

/** Red, green and blue, each 0–1. */
export type Rgb = readonly [number, number, number];

/** `#rgb` or `#rrggbb` as numbers; black for anything else. */
export function parseHex(hex: string): Rgb {
  const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex.trim());
  if (short) {
    const [, r = '0', g = '0', b = '0'] = short;
    return [parseInt(r + r, 16) / 255, parseInt(g + g, 16) / 255, parseInt(b + b, 16) / 255];
  }
  const long = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!long) return [0, 0, 0];
  const [, r = '00', g = '00', b = '00'] = long;
  return [parseInt(r, 16) / 255, parseInt(g, 16) / 255, parseInt(b, 16) / 255];
}

/** `#FFF` and `#ffffff` as one key. */
export function hexKey(hex: string): string {
  const [r, g, b] = parseHex(hex);
  const part = (value: number) =>
    Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/**
 * A colour in CMYK by arithmetic alone, with no profile: a grey becomes
 * black ink only, which is what text wants; any other colour is a rough
 * match, and a host that cares gives the printer's own numbers.
 */
export function naiveCmyk([r, g, b]: Rgb): Cmyk {
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return [0, 0, 0, 1];
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return [
    round((1 - r - k) / (1 - k)),
    round((1 - g - k) / (1 - k)),
    round((1 - b - k) / (1 - k)),
    round(k),
  ];
}
