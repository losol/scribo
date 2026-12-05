/**
 * Based on the Lexical playground's url.ts, copyright (c) Meta Platforms, Inc.
 * and affiliates, MIT licensed:
 * https://github.com/facebook/lexical/blob/main/packages/lexical-playground/src/utils/url.ts
 *
 * Which URLs a link in the editor may have. Both functions fail closed: what
 * they cannot parse, or do not explicitly support, is turned down.
 */

const SUPPORTED_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'sms:', 'tel:']);

/**
 * The URL a new link has until the link editor has been filled in. It is not
 * a valid URL, and `validateUrl` does not accept it: the editor inserts it
 * itself, see `placeholderLink.ts`.
 */
export const LINK_PLACEHOLDER_URL = 'https://';

// Relative URLs are resolved against this, only to find out what they are.
// `.invalid` is reserved (RFC 2606), so no real URL has this host.
const RELATIVE_BASE = 'https://relative.invalid';

function parse(url: string, base?: string): URL | null {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
}

/**
 * The URL when it is safe as the `href` of a link, and `about:blank` when not.
 *
 * Safe is an absolute URL with a supported protocol, or a relative URL. The
 * URL is parsed the way a browser parses an `href`, so `javascript:` written
 * with spaces, line breaks or capitals is recognised for what it is. A URL
 * that cannot be parsed, such as `https://`, is blanked too.
 */
export function sanitizeUrl(url: string): string {
  if (url.trim() === '') {
    return 'about:blank';
  }
  const parsedUrl = parse(url, RELATIVE_BASE);
  if (parsedUrl === null || !SUPPORTED_URL_PROTOCOLS.has(parsedUrl.protocol)) {
    return 'about:blank';
  }
  return url;
}

/**
 * Whether the text is a complete, absolute URL that a link may point to: the
 * whole text and not a part of it, with a supported protocol, and with a host
 * (`https://example.com`) or an address (`mailto:leo@example.com`) after it.
 *
 * Lexical asks this before it makes a link, from the link editor or from a
 * URL pasted over a selection.
 */
export function validateUrl(url: string): boolean {
  if (url !== url.trim() || /\s/.test(url)) {
    return false;
  }
  const parsedUrl = parse(url);
  if (parsedUrl === null || !SUPPORTED_URL_PROTOCOLS.has(parsedUrl.protocol)) {
    return false;
  }
  if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') {
    // The parser repairs `https:/example.com` and `https:example.com`, but
    // the text is saved as it was typed, and as an `href` on an https page
    // those are relative. So the `//` has to be there.
    return /^https?:\/\//i.test(url) && parsedUrl.hostname !== '';
  }
  return parsedUrl.pathname !== '';
}
