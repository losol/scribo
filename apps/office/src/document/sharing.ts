/**
 * Sharing a document, as the app knows it: the shapes its host answers with,
 * and the public link's address. A host that keeps documents may let their
 * owner share one with a group they are in (its members read it) or by a
 * public link (anyone with it reads). The rules are the host's; the app only
 * shows what it is told and asks for changes through `SharingStore`.
 *
 * Pure, and tested (`sharing.test.ts`).
 */

import { type DocumentEnvelope, readEnvelope } from './envelope';

/** A group a document may be shared with, as the host names it. */
export interface ShareGroup {
  id: string;
  name: string;
}

/**
 * Why a public link may not be made: under 13, not known to be 13 or over,
 * barred from the host's chat, or unavailable: the host can't make links now.
 */
export type LinkRefusal = 'under_13' | 'unknown' | 'barred' | 'unavailable';

/** How a document is shared, as its owner sees it. */
export interface Sharing {
  /** Every group the owner is in, and whether the document is shared with it. */
  groups: (ShareGroup & { shared: boolean })[];
  /**
   * Its public link, when it has one: when it was made, and its token, for the
   * owner to copy whenever they look. Null for a link the host can't show
   * again (made before it could, or it has lost what it makes them with); a
   * new link in its place can be.
   */
  link: { createdAt: string; token: string | null } | null;
  /** Whether the owner may make a public link. */
  mayMakeLink: boolean;
  /** Why not, when they may not. */
  linkRefusal?: LinkRefusal;
}

/** How a listed document is shared, for the list's signs. */
export interface SharingSign {
  groups: ShareGroup[];
  link: boolean;
}

/** A link's token as the address carries it: 32 bytes in base64url, 43 characters. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** The token in an address's hash (`#<token>`), or null when there is none of the right shape. */
export function tokenOfHash(hash: string): string | null {
  const token = hash.replace(/^#/, '').trim();
  return TOKEN.test(token) ? token : null;
}

/**
 * The public link to a document: the host's public page, with the token in
 * the fragment, which a browser never sends to a server, in a Referer or
 * anywhere else. Null when the page is not a path or an http(s) address, or
 * the token is not one.
 */
export function publicLinkOf(origin: string, publicPage: string, token: string): string | null {
  if (!TOKEN.test(token)) return null;
  let page: URL;
  try {
    if (/^\/(?![/\\])/.test(publicPage)) page = new URL(publicPage, origin);
    else if (/^https?:\/\//i.test(publicPage)) page = new URL(publicPage);
    else return null;
  } catch {
    return null;
  }
  if (page.protocol !== 'https:' && page.protocol !== 'http:') return null;
  page.search = '';
  page.hash = token;
  return page.href;
}

/** What a public link opened, as its page shows it. */
export type PublicAnswer =
  /** No token, one of the wrong shape, or one no link has (any more): the host does not say which. */
  | { status: 'broken' }
  /** A document of a newer schema, or a body this version cannot read. */
  | { status: 'unreadable' }
  /** The host could not be reached, or failed: trying again may mend it. */
  | { status: 'unreachable' }
  | { status: 'ready'; document: DocumentEnvelope };

/**
 * The public API's answer to a link's token. 404 is every kind of broken link
 * alike; anything else that is not a document is the host's trouble.
 */
export async function readPublicAnswer(
  response: Pick<Response, 'status' | 'ok' | 'json'>
): Promise<PublicAnswer> {
  if (response.status === 404) return { status: 'broken' };
  if (!response.ok) return { status: 'unreachable' };
  let raw: unknown;
  try {
    raw = await response.json();
  } catch {
    return { status: 'unreachable' };
  }
  const document =
    typeof raw === 'object' && raw !== null ? (raw as { document?: unknown }).document : undefined;
  const read = readEnvelope(document);
  return read.ok ? { status: 'ready', document: read.envelope } : { status: 'unreadable' };
}
