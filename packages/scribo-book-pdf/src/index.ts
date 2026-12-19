/**
 * A print file for Scribo's books: the core's layout drawn as PDF, the
 * inside pages as one file and the cover as another. Runs in a browser and
 * on a server alike.
 */
export type { Cmyk } from './colour.js';
export {
  type FontFiles,
  type OutputIntent,
  type PdfWarning,
  type PdfWarningCode,
  type RenderedPdf,
  type RenderPdfOptions,
  renderPdf,
} from './render.js';
