import type { Asset } from '@eventuras/scribo-book-core/book';

/**
 * The demo keeps no photo files: each picture is drawn here as an SVG, a sky,
 * a sun and a sea in the colours its asset names, and handed to the reader
 * as a data URL. A host would answer with the address of a scaled photo.
 */
const SCENES: Record<string, { sky: string; low: string; sea: string; sun: string }> = {
  sea: { sky: '#f6b26b', low: '#f9dcc4', sea: '#2f6f8f', sun: '#fff3c4' },
  boat: { sky: '#9fd3e6', low: '#e8f4f8', sea: '#1f5673', sun: '#ffffff' },
  ida: { sky: '#c9b6e4', low: '#f3e9ff', sea: '#4a4e8c', sun: '#ffe9f0' },
  ole: { sky: '#a8d5a2', low: '#eef7e4', sea: '#2e6b4f', sun: '#fffbe0' },
  pier: { sky: '#f4978e', low: '#fbc4ab', sea: '#3d405b', sun: '#fff1e6' },
  rain: { sky: '#8d99ae', low: '#cfd8e3', sea: '#2b2d42', sun: '#edf2f4' },
};

export function pictureUrl(asset: Asset, pixelsWide: number): string {
  const scene = SCENES[asset.id] ?? SCENES.sea;
  if (!scene) return '';
  const { width, height } = asset;
  const horizon = height * 0.62;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${pixelsWide}" height="${Math.round((pixelsWide * height) / width)}">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${scene.sky}"/><stop offset="1" stop-color="${scene.low}"/></linearGradient></defs>
<rect width="${width}" height="${height}" fill="url(#s)"/>
<circle cx="${width * 0.68}" cy="${horizon - height * 0.12}" r="${Math.min(width, height) * 0.09}" fill="${scene.sun}"/>
<rect y="${horizon}" width="${width}" height="${height - horizon}" fill="${scene.sea}"/>
<path d="M0 ${horizon + height * 0.1} Q ${width * 0.25} ${horizon + height * 0.07} ${width * 0.5} ${horizon + height * 0.1} T ${width} ${horizon + height * 0.1}" fill="none" stroke="${scene.low}" stroke-opacity="0.5" stroke-width="${height * 0.006}"/>
<path d="M0 ${horizon + height * 0.22} Q ${width * 0.25} ${horizon + height * 0.19} ${width * 0.5} ${horizon + height * 0.22} T ${width} ${horizon + height * 0.22}" fill="none" stroke="${scene.low}" stroke-opacity="0.35" stroke-width="${height * 0.006}"/>
</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
