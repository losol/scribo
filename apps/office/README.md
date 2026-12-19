# Los Office (Loskontoret)

Where a citizen keeps what they write: **Notater** (notes) and **Sangboka** (songs with chords
over the words). A standalone single-page app. Served by a host that keeps documents (civitas'
web, at `/nb/loskontoret`), it keeps them there, on the reader's account; on its own it keeps
them in the browser's localStorage. Either way it is private, and says so and where: «Bare du ser
dette, lagret i Mitt Losvik» or «… lagret i denne nettleseren».

The app began in civitas (Losvik Kommune's site) and moved here, next to the editor it is built
on; its concept, words and phases are in civitas' `docs/draft/losvik-office.md`. The editor is
this workspace's packages: `@eventuras/scribo-core`, `@eventuras/scribo-react` and
`@eventuras/scribo-chords`, on Lexical **0.50.0** exactly (the version Payload CMS uses), with
the song model (`Song`, `viewSong`, ChordPro and the rest) from `@eventuras/scribo-music-core/song`.

## Run it

Node 24 and pnpm 11, from the repo root:

```sh
pnpm install --frozen-lockfile
pnpm --filter @eventuras/los-office dev          # http://localhost:5183
pnpm --filter @eventuras/los-office test         # Vitest, no browser and no database
pnpm --filter @eventuras/los-office check-types
pnpm --filter @eventuras/los-office lint
pnpm --filter @eventuras/los-office build        # static files in dist/
pnpm --filter @eventuras/los-office preview      # serves dist/ on http://localhost:4183
```

Tests and the dev server read the scribo packages from source. The build bundles their built
files, so build them first: `pnpm build` at the root does everything in order. `pnpm lint`,
`pnpm test` and `pnpm build` at the root cover the app with the packages, and CI runs them.

Browser checks, in Chromium through Playwright. They are a local script, not part of CI, and
Playwright is not a dependency: the script takes it from wherever Node finds it (set `NODE_PATH`
if need be) and never downloads a browser.

```sh
pnpm --filter @eventuras/los-office build
pnpm --filter @eventuras/los-office e2e          # 322 checks at 1280×800 and again at 390×844
SHOTS_DIR=/some/folder pnpm --filter @eventuras/los-office shots   # the same, and screenshots
```

Set `BASE=http://localhost:5183/` to check a running dev server instead of the build.

## What is in it

- **The list** (`src/shell/document-list.tsx`): two shelves, Notater and Sangboka, each sorted by
  last change, with new, rename, delete (asks first) and empty states. «Last ned alt» gives every
  document as one JSON file.
- **A note** (`src/editor/note-editor.tsx`): paragraphs, bold, italic, strikethrough, two heading
  levels, bullet and numbered lists, checklists, quotes, links and Markdown shortcuts, on the
  scribo packages at 0.2.0.
  - **Checklists**: «Sjekkliste» in the toolbar, or `[ ] ` typed at the start of a line. An item is
    ticked by a click or a tap on its box (the item's leading edge; `styles.css` draws the box,
    Lexical draws none). They are stored as Lexical's own check list and go out as `- [ ]` and
    `- [x]` in Markdown.
  - **Links**: «Lenke» in the toolbar asks for the address in scribo-react's `LinkEditor`, with
    the app's nb and en words; with the caret in a link it shows the address, to open, change or
    remove. Only `http`, `https`, `mailto` and `tel` addresses are taken (`example.com` gets
    `https://`); `javascript:` and the rest are refused, and the field says so.
- **A song** (`src/shell/song-page.tsx`), in the three parts the chords package keeps apart:
  - the editor (`src/editor/song-editor.tsx`): Lexical with `ChordsReactExtension`, where typing
    `[Am]` makes a chord;
  - the reader (`SongReader`) and play mode (`PlayMode`, Spillemodus): drawn from the `Song`
    model read out of the stored JSON, with no editor mounted.

  Transpose, capo and H/B are view settings: state of the page, handed to all three, never stored.
- **Autosave** (`src/document/autosave.ts`): debounced, one save at a time, each naming the
  revision it started from, shown as «Lagrer …» and «Lagret». Two tabs on one document meet in
  the revision check: the second gets «Behold min som kopi» or «Hent den nye». Leaving a document
  saves first; if that fails the page stays, with the text on it and «Gå likevel» as the way out.
- **Export and import** (`src/document/bodies.ts`): a note as Markdown, a song as ChordPro
  (`.cho`), ChordPro into a new song. All three use the packages' own functions. A ChordPro
  file is read with the chords package's `readChordPro`: it tells from the chords and the key
  whether the file is written with H, stores English names, answers «ambiguous» for a bare B
  (also one in the key alone), which the app asks about («Hva betyr B i denne sangen?»), and
  «empty» for a file with no song lines («Fant ingen sang i fila.»).
- **ChordPro, in one place per song** (`src/shell/chordpro-actions.tsx`, Ratio UI's `SplitButton`
  and `Menu`):
  - The song book's head has «Lim inn ChordPro», a split button: the main part opens the paste
    dialog, the arrow holds «Hent fra fil…», the file import above.
  - A song's page (one's own, and one shared with one) has «Kopier ChordPro», which puts the
    song's ChordPro (`songChordPro`, as stored) on the clipboard and says «Kopiert» in a toast
    (Ratio UI's `ToastRenderer`, mounted in `app.tsx`); its arrow holds «Last ned ChordPro».
  - A song's row in the list, own or in «Delt med meg», has no room for a split button at 390 px,
    so it has one small button («ChordPro: kopier eller last ned») that opens a menu with the same
    two items. A note's row keeps its Markdown download.
  - Copying from a row reads the song from the store first. The text is handed to the clipboard
    as a promise in a `ClipboardItem` (`src/shell/clipboard.ts`), so the write starts while the
    press is still the reader's, which Safari asks for; elsewhere it falls back to `writeText`.
  - The split button's arrow has no label of its own in Ratio UI 2.39; `NamedSplitButton` names
    it («Flere ChordPro-valg») on the element. On the keyboard: Tab reaches the main part and
    then the arrow; Enter, Space or ArrowDown on the arrow opens its menu with the first item
    focused, the arrows move, Enter picks, and Escape closes it and gives focus back to the arrow.
    The row's menu works the same way.
- **Paste** (`src/shell/paste-song-dialog.tsx`): a large field, «Lim inn ChordPro eller akkorder
  over tekst», with a preview under it of the song as it will look (title, sections, chords over
  the words, in the notation it was written in), or a plain line when there is no song in it.
  `readPastedSong` in `bodies.ts` decides: text with a ChordPro directive or a chord in brackets is
  read as ChordPro (`readChordPro` reads only ChordPro); text with no ChordPro but with a line of
  chords, as chords over lyrics (the package's `parseChordsOverLyrics`, which pairs chords and
  words by column; a `[Refreng]` heading there is not taken for a chord); prose, with neither, is
  no song. A bare B is asked about in the dialog, as for a file. «Lag sang» makes it a song. The
  clipboard is read only when «Lim inn fra utklippstavla» is pressed, and only offered where the
  browser can; the field works without it.
- **Paste in the song editor** (scribo-chords' own, on by default since 0.4.0): text pasted into
  a song that reads as one, in ChordPro or as chords over lyrics, becomes sections and lines with
  chords at the caret, not text. Which text is a song is the package's `detectSongFormat`, stricter
  than the dialog's rule above: one line or prose with a stray `[A]` stays text. A copy from the
  editor itself, and text that is no song, paste as before. One paste is one undo step.
- **Sharing**, where the host offers it (`store.sharing`, `src/shell/share-dialog.tsx`): «Del» on
  one's own document shares it with a family one is in, whose members read it, and makes,
  replaces or turns off its public link. The link's address is shown with «Kopier lenke» each
  time the dialog opens, from the token the host sends the owner (`Sharing.link.token`). A link
  the host can't show again (`token: null`: made before it could, or the host has lost what it
  makes links with) is said to be on, «Denne lenka kan ikke vises igjen», with «Lag ny lenke» to
  get one that can be copied, the old one then stopping. A host that can't make links now says
  so (`linkRefusal: "unavailable"`), and the link it has is still on and can be turned off. The list
  signs a shared document (a family, a link), and a third shelf, «Delt med meg», holds what
  others share with the reader: read-only (`src/shell/read-only-document.tsx`: a note in an
  editor that is not editable, a song in the reader and play mode), with download. A document's
  head says who sees it. On its own the app has no store that shares, and shows none of this.
- **The public link's page** (`src/public-app.tsx`): one document, read-only, by the token in
  the address's fragment; see «The public link».
- **nb and en** (`src/messages/`): two typed catalogs, Bokmål by default, no i18n library. `en.ts`
  is typed as `nb.ts`, and a test compares their keys.

Not in it, on purpose: rewards, live editing (Yjs), a server of its own (the API it can talk to
is its host's), and sharing on its own: who is in which family is the host's to know.

## The document

A document is stored as Lexical JSON in an envelope (`src/document/envelope.ts`):

```ts
{ schema: 1, kind: "note" | "song", title, body, revision, updatedAt }
```

`body` is the editor state as Lexical serializes it. `schema` is the version of the envelope and
of what a body may hold; `readEnvelope` migrates an older one step by step through `MIGRATIONS`
(empty while 1 is the only schema), and a document from a newer app is left alone: not listed,
never overwritten, still in the export. scribo-core has no envelope or migration helpers yet (its
README lists them as planned), so this is local until it has.

`readEnvelope` also checks the shape of the body: a root, and under it a tree of objects with a
string `type`. A record that fails is unreadable, as a damaged one is; it does not reach an editor
or the song model.

A song has two places for a title, the envelope and the song node. The envelope's wins: it is
handed to `SongReader` and `PlayMode` as their `title`, and put on the song for an export
(`songOfDocument`), so the list, the reader and an export agree. A title changed on the song's
page is written to the node as well (`setSongMeta`), so the two are the same from then on; a
rename from the list changes the envelope only, until the song is next edited.

The words for a new section («Vers», «Refreng») live on the editor, where the chords package's
`SectionButtons` writes them from the app's catalog; switching language changes the words of
sections added after it, without a remount. Headings already written keep their text.

A song's key is stored in English names (`Bm`, `Bb`), as its chords are. The key field shows and
reads it in the notation the song is shown in (`storedSongKey`, on the package's `toStoredKey`): where H is shown, a typed `Hm` is
stored as `Bm` and a typed `B` as `Bb`. Text that is not a key is not stored.

## The store

The app's only connection to the outside is `OfficeStore` (`src/store/office-store.ts`):

```ts
interface OfficeStore {
  list(): Promise<DocumentSummary[]>; // newest change first, no bodies
  get(id: string): Promise<OfficeDocument | null>;
  create(document: NewDocument): Promise<CreateResult>;
  save(id: string, change: DocumentChange, expectedRevision: number): Promise<SaveResult>;
  delete(id: string): Promise<boolean>;
  export(): Promise<OfficeExport>;
  sharing?: SharingStore; // only a host's store: get, setGroups, makeLink, revokeLink
}
```

A summary or a document that is someone else's, shared with the reader, has `access: "read"`,
`owner` (their name) and `groups` (the families it reaches the reader through); one's own has no
`access`, and in the list `sharing: { groups, link }` for its signs (`isShared`). The app never
saves, drafts or deletes one with `access: "read"`. `SharingStore`'s refusals are values too
(`not-found`, `invalid-groups`, `link-not-allowed`, `unavailable`); `makeLink` answers with the
token, and `get` gives it again in `link.token` (null for a link the host can't show again). A
host that can't make links now (`503 link_unavailable`) is `link-not-allowed`, and the sharing
then says why (`linkRefusal: "unavailable"`).

Expected failures are values, not exceptions. `save` answers `{ ok: false, reason: "conflict",
current }` when the stored revision is not the expected one, `"not-found"` for a document that is
gone, and `"unavailable"` when the store could not write (with `limit: "size" | "count"` when the
store named a limit, which trying again will not help). A read or a delete that cannot reach the
store at all rejects (`StoreUnreachable`); only `httpStore` ever does, and the list and the
document page show «Fikk ikke hentet dokumentene» with «Prøv igjen».

| Store         | Where                       | Used by                                               |
| ------------- | --------------------------- | ----------------------------------------------------- |
| `httpStore`   | `src/store/http-store.ts`   | the app when a host says where its API is: documents on the host's server |
| `localStore`  | `src/store/local-store.ts`  | the app on its own: one localStorage key per document |
| `memoryStore` | `src/store/memory-store.ts` | tests, and a browser that blocks storage (with a warning) |

The store is chosen in one place, `src/main.tsx`, from what the page says (see «Served by a
host»), and reaches the components through `StoreProvider`. All three pass the same tests
(`src/store/store.test.ts`); `httpStore` runs them against a server in memory
(`src/store/fake-server.test-helper.ts`) that answers as civitas' API does.

`localStore` reads the revision and writes the document under a lock named by the document's key
(Web Locks, which hold across tabs), and deletes under it too. Without it two tabs could both pass
the revision check and one edit be lost silently. Where the browser has no Web Locks the lock is
a queue in the tab, and across tabs the revision check stands alone.

### Drafts: what was not saved when the page closed

The lock makes a save asynchronous, as a save to a server is, and a browser does not wait for one
while a page closes. So when a page is hidden or closed, its unsaved text is first written as a
**draft** (`src/document/drafts.ts`, key `loskontoret:draft:<id>`), in one synchronous step, and
then saved if there is time. A draft is cleared when a save goes through. One that is left is
picked up the next time the document is opened: the page starts from the draft, at the revision
the draft started from, and saves it as an ordinary change. If the store has moved on meanwhile,
that save is a conflict with the usual two choices; nothing is overwritten.

Drafts are the one thing the app keeps outside `OfficeStore`. They are not documents: not listed,
not in «Last ned alt», and local to the browser whatever the store is. With `httpStore` that
means text not yet saved can lie in the browser of a shared computer until the document is next
opened there (or found gone, which clears it); the host's privacy page should say so, and civitas'
does.

### `httpStore`

`httpStore({ baseUrl, fetch })` keeps documents through an HTTP API, as civitas serves at
`/api/v1/office` (documented in civitas' `apps/web/app/features/office/README.md`):

| Method                     | Request                                                              | Answer                                                                               |
| -------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `list()`                   | `GET {base}/docs`                                                    | `{ documents, shared }`: one's own and those shared with one, as one list            |
| `get(id)`                  | `GET {base}/docs/:id`                                                | `{ document }`, with `access`; 404 gives `null`                                      |
| `create(doc)`              | `POST {base}/docs` with `{ schema, kind, title, body }`              | `201 { document }` at revision 1                                                     |
| `save(id, change, expect)` | `PUT {base}/docs/:id` with `{ schema, title, body }`, `If-Match: "<expect>"` | 200 gives `ok`; **409 `{ current }` gives `conflict`**; 404 `not-found`; 403 `read_only` gives `unavailable` with `readOnly` |
| `delete(id)`               | `DELETE {base}/docs/:id`                                             | 204 `true`, 404 `false`                                                              |
| `export()`                 | `GET {base}/export`                                                  | the export                                                                           |
| `sharing.get(id)`          | `GET {base}/docs/:id/sharing`                                        | `{ sharing }`, with `link: { createdAt, token }`; 404 gives `null`                   |
| `sharing.setGroups(id, ids)` | `PUT {base}/docs/:id/sharing` with `{ groupIds }`                  | `{ sharing }`; 400 `invalid_groups`; 404 `not-found`                                 |
| `sharing.makeLink(id)`     | `POST {base}/docs/:id/sharing/link` with `{}`                        | `201 { sharing, token }`; 403, and 503 `link_unavailable`, give `link-not-allowed`   |
| `sharing.revokeLink(id)`   | `DELETE {base}/docs/:id/sharing/link`                                | `{ sharing }`                                                                        |

- A write that got no answer, a 5xx, or any refusal the table does not name is `unavailable`,
  which autosave keeps and tries again. `413` or `{ "error": "too_large" }` adds `limit: "size"`,
  `{ "error": "full" }` adds `limit: "count"`, and the page says which.
- Who the reader is stays in the `fetch` the store is given: a session cookie on the same host
  needs only the browser's own (`main.tsx` wraps it to load the page again on a 401, so the host
  can sign the reader in), a bearer token is a `fetch` that adds the header.
- A save is sent with `keepalive`, so it may arrive though the page is closing, when it is small
  enough for a browser to allow that (48 kB; they allow 64 kB in all). A browser that refuses is
  asked once more without. The draft covers the rest.
- A save can arrive while its answer is lost. The next try then gets a 409 whose `current` is
  one revision on and holds exactly what was sent: that is this page's own save, and is answered
  `ok`, not as a conflict with oneself.
- A title is sent as the server keeps it (`documentTitle` in `src/document/title.ts`: one line,
  single spaces, at most 200 characters), so that what comes back is what was sent and the rule
  above holds for a title typed with two spaces. The rule is a copy of civitas'; a test in
  civitas (`apps/web/app/features/office/title-agreement.test.ts`) holds the two together.
- A 200 for one document that is not a document (cut short, a proxy's page) rejects like a failed
  read. It is never `null`: `null` means «gone», and the page then throws away its draft.
- Everything that comes back is read as an envelope (`readEnvelope`). A document of a newer
  schema is not listed and not opened, so never overwritten, and is still in the export, under
  `unreadable`.

## Served by a host

The app is static files and learns nothing from its build about where it runs. A host that keeps
documents says so in the HTML it serves the app's `index.html` as, and `src/host.ts` reads it:

```html
<html lang="nb">                                        <!-- the language to start in -->
<meta name="los-office:api" content="/api/v1/office" /> <!-- the base httpStore takes -->
<meta name="los-office:public-page" content="/nb/loskontoret/delt" /> <!-- where a public link opens -->
<meta name="los-office:host" content="Mitt Losvik" />   <!-- «lagret i Mitt Losvik» -->
<meta name="los-office:home" content="/nb" />           <!-- «Til Mitt Losvik» -->
<link rel="alternate" hreflang="en" href="/en/los-office" /> <!-- the page in another language -->
```

Only `los-office:api` makes a host; the rest are optional. With it the app uses `httpStore`, takes
its language from `<html lang>`, and its language switch goes to the alternate address (keeping
the `#/d/<id>`). Without it (its own dev server, `vite preview`, a plain file server) nothing
changes: `localStore`, the language remembered in the browser. No environment variable, build
flag or feature flag is involved, so one build serves both. Addresses are followed only when they
are a path on the host or an http(s) address.

The build's asset paths are relative (`./assets/…`); a host that serves the page at one address
and the files at another rewrites them, as civitas does.

`los-office:public-page` is optional: without it the share dialog offers families only, never a
link, since the app would not know where one opens.

### The public link

A public link is the host's public page with the token as its fragment:
`/nb/loskontoret/delt#<token>` (`publicLinkOf` in `src/document/sharing.ts`). That page says
`los-office:public-api` in place of `los-office:api` (`readPublicHost`; a page with both is no
host of either kind), and `src/main.tsx` then renders `PublicApp` alone: no store, no list, no
drafts, no saving, nothing kept in the browser. It takes the token from `location.hash`
(`tokenOfHash`: 43 characters of base64url, else it is not sent at all), sends it to the public
API in the `Office-Share-Token` header with `credentials: "omit"`, `cache: "no-store"` and no
referrer, and shows the document with `ReadOnlyDocument`. A fragment never leaves the browser, so
no server log and no `Referer` holds the token.

What it shows: the document, with «Alle med lenka kan lese dette»; for a 404, whatever the
cause, «Denne lenka virker ikke (lenger)»; for a document of a newer schema, «Dokumentet kan ikke
vises»; for a host that fails, «Prøv igjen». The tab says «Loskontoret» only, and the language
switch goes to the other language's page with the same fragment. The page reads a new fragment
without a reload.

## Boundary

The app is a product of its own that a host serves; the editor packages do not know it, and it
knows no host. So:

1. **No host's package and no path that leaves the folder**, in source, styles, scripts or
   `index.html`. `src/boundary.test.ts` scans them all and fails otherwise. `vite.config.ts` may
   read one file outside: the workspace's `vite.workspace.ts`, for the source aliases.
2. **Dependencies**: the scribo packages as `workspace:^`, everything else from npm, Lexical
   pinned exactly; all of them dev dependencies, since the build bundles them. The same test
   checks it.
3. **`OfficeStore` is the only way to documents.** Components get it from `useStore()`. The
   drafts above are the one exception, and are the browser's own in any setup.
4. **Its own config**: `vite.config.ts` (Vitest's too), `tsconfig.json` (extends nothing),
   `index.html`, `src/styles.css`, `.gitignore`. Lint and format are the workspace's Biome, which
   lets `apps/**` import without file extensions. No script in `package.json` reaches outside
   the folder; the test checks that as well.
5. **Its own words**: the message catalogs are local.

## The package

`@eventuras/los-office` on npm is the built app and nothing else: `dist/` (an `index.html` and
`assets/`), with relative paths, so it can be served from any folder. It has no entry point to
import and no dependencies; what it was built with is inside the bundle. A host installs it,
finds the folder and copies or serves it:

```js
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const dist = path.join(path.dirname(require.resolve('@eventuras/los-office/package.json')), 'dist');
```

Then it serves `index.html` with the `los-office:*` meta tags described above. A version of the
package holds the versions of the scribo packages, Ratio UI and Lexical it was built with; a
change in one of them reaches hosts only with a new release of this package, which takes a
changeset of its own (see `RELEASE.md` at the root). The fonts in `assets/` are Ratio UI's, under
the SIL Open Font License.

## How civitas serves it

Decided and done (phase 1 of the concept): **the web serves the built SPA** under
`/nb/loskontoret` and `/en/los-office`, to signed-in citizens. Same host, so the session cookie
says who is reading and there is no CORS; the page carries the hints above, and the app keeps its
documents through `/api/v1/office/*` in civitas' database, private to the citizen. The web's
build copies this app's `dist/` into its own (`apps/web/scripts/copy-office.mjs`); the web
imports no code from here and this app none from there. The details are in
`apps/web/app/features/office/README.md`.

The other answer, the app on a host of its own with bearer tokens, stays possible: the API takes
bearer tokens already, and `httpStore` takes the `fetch` that would carry one. It would need CORS
on the API and a token flow.

## What comes next

By the concept's phases; each is useful alone.

1. **Versions** (civitas): an `office_doc_versions` table, so a save keeps what it replaced and a
   deleted or overwritten text can be brought back. Until then a save replaces, a delete is for
   good, and the app says so. The privacy page changes with it.
2. **More sharing**: a family and a public link are done (grants per document, read-only for
   the others). Next: Prat groups, editing together, and binders with an audience (the tables
   have the binder and its audience already; only `private` is used). A report or takedown tool
   for public links, and «Lag din egen kopi» of a document shared with one, are not made yet.
3. **Live editing with Yjs**, later: the same nodes and the same JSON. The editor components
   would take their sync as a prop and mount the collaboration plugin in place of autosave.

Also waiting on scribo: the envelope with migrations, and labels for the core's toolbar items
(scribo issue #56; until then `editor-toolbar.tsx` names them from the app's catalog by item id). And small
things here: moving documents written in the browser (before the app was served) to the account
is not offered; «Last ned alt» there gives them as a file.

## Limits of this version

- Light colours only; Ratio UI's Tabula theme, as web uses.
- One bundle (about 700 kB, 225 kB gzipped): the list imports the headless editors for export
  and new documents. Splitting it is easy and not done.
- Editing chords on a touch keyboard has not been tried on a real phone; the browser checks at
  390 px type with a keyboard.
- Only Chromium has been checked.
- Served by a host, the app needs the network: there is no offline list, and a document opens
  only when the host answers. What is typed while the network is away stays on the page, is
  tried again at the next change, and is kept as a draft if the page closes.
- The e2e script checks the app on its own (`localStore`), a song shared with the reader (its row
  in «Delt med meg» and its page, copy and download) against an API the script answers itself,
  the public link's page against a public API the script answers itself, and the share dialog's
  public link (made, shown again on reopening and copied, made anew, turned off; an old link
  that can't be shown again; a host that can't make links) against an API it answers too. The
  rest of the signed-in sharing (families, «Delt med meg», a member reading) was checked by hand
  against civitas' local stack with a script of the same kind, not by anything in the repository.
