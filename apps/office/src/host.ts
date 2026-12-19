/**
 * What the page that serves the app tells it. The app is a static bundle and
 * knows nothing of where it runs; a host that keeps the documents says so in
 * the page's own HTML, and the app reads it here and nowhere else:
 *
 *   <html lang="nb">                                  the language to start in
 *   <meta name="los-office:api" content="/api/…">     where the documents are (the base `httpStore` takes)
 *   <meta name="los-office:public-page" content="…">  where a public link opens, to write one with
 *   <meta name="los-office:host" content="…">         what that place is called: «Lagret i …»
 *   <meta name="los-office:home" content="/nb">       the way back to the host's own pages
 *   <link rel="alternate" hreflang="en" href="…">     this page in another language
 *
 * Only the first `meta` makes a host. Without it (the app's own dev server,
 * a preview, a plain file server) there is none, and the documents stay in
 * the browser. The README's «Served by a host» has the contract.
 *
 * The page a public link opens says `los-office:public-api` instead
 * (`readPublicHost`): the app then reads the one document the link's token
 * opens, and nothing else. A page with both is no host of either kind.
 */
export interface Host {
  /** The API's base address, as `httpStore` takes it. */
  api: string;
  /** What to call the place the documents are kept. */
  name: string;
  /** The host's own front page, if it named one. */
  home: string | null;
  /** The language the host serves this page in, if the app has it. */
  lang: string | null;
  /** This page in other languages, by language. */
  alternates: Readonly<Record<string, string>>;
  /** Where a public link opens, if the host offers them: a public link is this page with the token as its hash. */
  publicPage: string | null;
}

/** The page a public link opens, as its host describes it. */
export type PublicHost = Omit<Host, 'publicPage'>;

/** The part of a `Document` the hints are read from, so a test can hand in a fake. */
export interface HintSource {
  documentElement: { lang: string };
  querySelector(selector: string): { getAttribute(name: string): string | null } | null;
  querySelectorAll(selector: string): Iterable<{ getAttribute(name: string): string | null }>;
}

/** An address the app will follow or call: a path on this host, or a full http(s) address. Nothing else. */
function address(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (/^\/(?![/\\])/.test(trimmed) || /^https?:\/\/[^/\s]+/i.test(trimmed)) return trimmed;
  return null;
}

const metaOf = (source: HintSource) => (name: string) =>
  source.querySelector(`meta[name="los-office:${name}"]`)?.getAttribute('content');

/** What both kinds of host say alike: the name, the way home, the language and the other languages. */
function hostOf(source: HintSource, api: string): PublicHost {
  const meta = metaOf(source);
  const alternates: Record<string, string> = {};
  for (const link of source.querySelectorAll('link[rel="alternate"][hreflang]')) {
    const lang = link.getAttribute('hreflang')?.trim();
    const href = address(link.getAttribute('href'));
    if (lang && href) alternates[lang] = href;
  }
  return {
    api,
    name: meta('host')?.trim() || hostNameOf(api),
    home: address(meta('home')),
    lang: source.documentElement.lang.trim() || null,
    alternates,
  };
}

export function readHost(source: HintSource): Host | null {
  const meta = metaOf(source);
  const api = address(meta('api'));
  if (!api || meta('public-api') != null) return null;
  return { ...hostOf(source, api), publicPage: address(meta('public-page')) };
}

/** The page a public link opens: the public API a token is read through. Null on any other page, a reader's own host's too. */
export function readPublicHost(source: HintSource): PublicHost | null {
  const meta = metaOf(source);
  const api = address(meta('public-api'));
  if (!api || meta('api') != null) return null;
  return hostOf(source, api);
}

/** A host that gave no name is called by its address. */
function hostNameOf(api: string): string {
  if (api.startsWith('/')) return globalThis.location?.host ?? api;
  try {
    return new URL(api).host;
  } catch {
    return api;
  }
}
