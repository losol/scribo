import type { Asset } from '@eventuras/scribo-book-core/book';

/**
 * The host's answer to «where is this photo, about this wide?». The reader
 * keeps no files: it asks for each width it offers the browser.
 */
export type ImageUrl = (asset: Asset, pixelsWide: number) => string;

/** The widths offered to the browser, where the photo is at least that wide. */
export const IMAGE_WIDTHS = [320, 640, 960, 1280, 1920, 2560, 3840] as const;

export interface ImageSources {
  src: string;
  srcSet: string;
  width: number;
  height: number;
}

/**
 * A photo's `src` and `srcset`: the standard widths up to the photo's own, and
 * the photo's own width where it is smaller than the largest of them. Nothing
 * wider than the original is asked for.
 */
export function imageSources(asset: Asset, imageUrl: ImageUrl): ImageSources {
  const widths: number[] = IMAGE_WIDTHS.filter((width) => width < asset.width);
  const largest = IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1] ?? asset.width;
  if (asset.width <= largest) widths.push(asset.width);
  const fallback =
    widths.find((width) => width >= 1280) ?? widths[widths.length - 1] ?? asset.width;
  return {
    src: imageUrl(asset, fallback),
    srcSet: widths.map((width) => `${imageUrl(asset, width)} ${width}w`).join(', '),
    width: asset.width,
    height: asset.height,
  };
}
