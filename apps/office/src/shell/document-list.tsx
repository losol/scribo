import { Button } from '@eventuras/ratio-ui/core/Button';
import { EmptyState } from '@eventuras/ratio-ui/core/EmptyState';
import {
  BookOpen,
  Download,
  FileText,
  Link as LinkIcon,
  Pencil,
  Plus,
  ScrollText,
  Send,
  Trash2,
  Upload,
  Users,
} from '@eventuras/ratio-ui/icons';
import { Dialog } from '@eventuras/ratio-ui/layout/Dialog';
import type { Notation, Song } from '@eventuras/scribo-music-core/song';
import {
  type ChangeEvent,
  type FormEvent,
  type JSX,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  emptyNoteBody,
  emptySongBody,
  exportJson,
  fileName,
  importChordPro,
  noteMarkdown,
  songBody,
  songChordPro,
} from '../document/bodies';
import { browserDrafts } from '../document/drafts';
import type { DocumentKind } from '../document/envelope';
import { MAX_TITLE } from '../document/title';
import { formatWhen, listOf, useLocale } from '../messages';
import { type CreateResult, type DocumentSummary, isShared, type NewDocument } from '../store';
import { NamedSplitButton, SongChordProMenu } from './chordpro-actions';
import { downloadText } from './download';
import { useHostName } from './host-context';
import { PasteSongDialog } from './paste-song-dialog';
import { documentHref, navigate } from './route';
import { ShareDialog } from './share-dialog';
import { useStore } from './store-context';

type Asking =
  | { what: 'rename'; document: DocumentSummary }
  | { what: 'share'; document: DocumentSummary }
  | { what: 'delete'; document: DocumentSummary }
  /** A ChordPro file whose B could be either note. */
  | { what: 'notation'; text: string }
  /** «Lim inn ChordPro»: a song pasted as text. */
  | { what: 'paste' };

export function DocumentList(): JSX.Element {
  const store = useStore();
  const { m, locale } = useLocale();
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [problem, setProblem] = useState('');
  // Set when the store could not be read: the list is then not known, which is not the same as empty.
  const [unread, setUnread] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const host = useHostName();

  /** Why a write did not go through, in the reader's words. */
  const whyNot = (result?: Extract<CreateResult, { ok: false }>) => {
    if (result?.limit === 'size') return m.tooLargeText;
    if (result?.limit === 'count') return m.tooManyText;
    return host ? m.storageFailedAt(host) : m.storageFailed;
  };

  const refresh = useCallback(
    () =>
      store.list().then(
        (listed) => {
          setDocuments(listed);
          setUnread(false);
        },
        // What is shown stays; a store in the browser never fails to list.
        () => setUnread(true)
      ),
    [store]
  );
  useEffect(() => {
    const load = () => void refresh();
    load();
    // Another tab may have changed what this one lists.
    window.addEventListener('storage', load);
    window.addEventListener('focus', load);
    return () => {
      window.removeEventListener('storage', load);
      window.removeEventListener('focus', load);
    };
  }, [refresh]);

  const create = async (document: NewDocument, fresh: boolean) => {
    const made = await store.create(document);
    if (made.ok) navigate(documentHref(made.document.id, fresh));
    else setProblem(whyNot(made));
  };

  const importSong = (text: string, notation?: Notation) => {
    const read = importChordPro(text, m.untitledSong, notation);
    if (read.ok) void create({ kind: 'song', title: read.title, body: read.body }, false);
    else if (read.reason === 'ambiguous-b') setAsking({ what: 'notation', text });
    else setProblem(m.importFailedEmpty);
  };

  const createSong = ({ title, song }: { title: string; song: Song }) => {
    setAsking(null);
    setProblem('');
    void create({ kind: 'song', title, body: songBody(song) }, false);
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So the same file can be chosen again.
    event.target.value = '';
    if (!file) return;
    setProblem('');
    importSong(await file.text());
  };

  /** Runs something that reads the store, and says so when the store cannot be reached. */
  const reaching = async (work: () => Promise<void>) => {
    setProblem('');
    try {
      await work();
    } catch {
      setProblem(host ? m.storageFailedAt(host) : m.storageFailed);
    }
  };

  /** A song's ChordPro, read from the store; rejects when it is gone or cannot be reached. */
  const chordProOf = async (summary: DocumentSummary) => {
    const document = await store.get(summary.id);
    if (!document) {
      void refresh();
      throw new Error('The song is gone.');
    }
    return songChordPro(document);
  };

  const download = async (summary: DocumentSummary) => {
    const document = await store.get(summary.id);
    if (!document) return void refresh();
    if (document.kind === 'song') {
      downloadText(fileName(document.title, 'cho'), songChordPro(document), 'text/plain');
    } else {
      downloadText(fileName(document.title, 'md'), noteMarkdown(document), 'text/markdown');
    }
  };

  const downloadAll = async () => {
    const everything = await store.export();
    const day = everything.exportedAt.slice(0, 10);
    downloadText(`loskontoret-${day}.json`, exportJson(everything), 'application/json');
  };

  const rename = async (summary: DocumentSummary, title: string) => {
    const document = await store.get(summary.id);
    if (document && title && title !== document.title) {
      const saved = await store.save(
        document.id,
        { title, body: document.body },
        document.revision
      );
      if (!saved.ok && saved.reason === 'unavailable') setProblem(whyNot(saved));
    }
    setAsking(null);
    await refresh();
  };

  const remove = async (summary: DocumentSummary) => {
    setAsking(null);
    await store.delete(summary.id);
    browserDrafts().clear(summary.id);
    await refresh();
  };

  const section = (kind: DocumentKind) => {
    const song = kind === 'song';
    const own =
      documents?.filter((document) => document.kind === kind && !isShared(document)) ?? [];
    const add = () =>
      void create(
        song
          ? {
              kind,
              title: m.untitledSong,
              body: emptySongBody(m.untitledSong, `${m.chords.sections.verse} 1`),
            }
          : { kind, title: m.untitledNote, body: emptyNoteBody() },
        true
      );
    const Icon = song ? BookOpen : FileText;
    return (
      <section className="office-shelf" aria-labelledby={`shelf-${kind}`} data-kind={kind}>
        <div className="office-shelf-head">
          <h2 id={`shelf-${kind}`}>
            <Icon size={22} aria-hidden="true" />
            {song ? m.songbook : m.notes}
          </h2>
          <div className="office-shelf-actions">
            {song && (
              <NamedSplitButton
                variant="outline"
                size="sm"
                icon={<ScrollText size={16} aria-hidden="true" />}
                onClick={() => {
                  setProblem('');
                  setAsking({ what: 'paste' });
                }}
                actions={[
                  {
                    id: 'file',
                    label: m.chordProFromFile,
                    icon: <Upload size={16} aria-hidden="true" />,
                    onClick: () => fileInput.current?.click(),
                  },
                ]}
                menuLabel={m.chordProMore}
                testId="chordpro-in"
              >
                {m.pasteChordPro}
              </NamedSplitButton>
            )}
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={16} aria-hidden="true" />}
              onClick={add}
              testId={`new-${kind}`}
            >
              {song ? m.newSong : m.newNote}
            </Button>
          </div>
        </div>
        {documents !== null && own.length === 0 ? (
          <EmptyState
            size="sm"
            icon={<Icon size={28} aria-hidden="true" />}
            title={song ? m.noSongsTitle : m.noNotesTitle}
            description={song ? m.noSongsText : m.noNotesText}
          />
        ) : (
          <ul className="office-documents">
            {own.map((document) => (
              <li key={document.id} data-testid="document">
                <a href={documentHref(document.id)} className="office-document-link">
                  <span className="office-document-title">{document.title}</span>
                  <span className="office-document-when">
                    {m.changed(formatWhen(document.updatedAt, locale))}
                    <ShareSigns document={document} />
                  </span>
                </a>
                <div
                  className="office-document-actions"
                  role="group"
                  aria-label={m.actionsFor(document.title)}
                >
                  {store.sharing && (
                    <button
                      type="button"
                      title={m.share}
                      aria-label={m.share}
                      onClick={() => setAsking({ what: 'share', document })}
                      data-testid="share"
                    >
                      <Send size={18} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    title={m.rename}
                    aria-label={m.rename}
                    onClick={() => setAsking({ what: 'rename', document })}
                  >
                    <Pencil size={18} aria-hidden="true" />
                  </button>
                  {song ? (
                    <SongChordProMenu
                      chordPro={() => chordProOf(document)}
                      onDownload={() => void reaching(() => download(document))}
                    />
                  ) : (
                    <button
                      type="button"
                      title={m.exportMarkdown}
                      aria-label={m.exportMarkdown}
                      onClick={() => void reaching(() => download(document))}
                    >
                      <Download size={18} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    title={m.delete}
                    aria-label={m.delete}
                    onClick={() => setAsking({ what: 'delete', document })}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  const shared = documents?.filter(isShared) ?? [];
  /** What others have shared with a group the reader is in: only when there is some. To read, not to change. */
  const sharedShelf = shared.length > 0 && (
    <section
      className="office-shelf office-shared-shelf"
      aria-labelledby="shelf-shared"
      data-kind="shared"
    >
      <div className="office-shelf-head">
        <h2 id="shelf-shared">
          <Users size={22} aria-hidden="true" />
          {m.sharedWithMe}
        </h2>
      </div>
      <ul className="office-documents">
        {shared.map((document) => (
          <li key={document.id} data-testid="shared-document">
            <a href={documentHref(document.id)} className="office-document-link">
              <span className="office-document-title">
                {document.kind === 'song' ? (
                  <BookOpen size={16} aria-hidden="true" />
                ) : (
                  <FileText size={16} aria-hidden="true" />
                )}{' '}
                {document.title}
              </span>
              <span className="office-document-when">
                {m.sharedFrom(document.owner ?? '')} ·{' '}
                {listOf(
                  (document.groups ?? []).map((group) => group.name),
                  locale
                )}{' '}
                · {m.changed(formatWhen(document.updatedAt, locale))}
              </span>
            </a>
            {document.kind === 'song' && (
              <div
                className="office-document-actions"
                role="group"
                aria-label={m.actionsFor(document.title)}
              >
                <SongChordProMenu
                  chordPro={() => chordProOf(document)}
                  onDownload={() => void reaching(() => download(document))}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <>
      <div className="office-intro">
        <div>
          <h1>{m.appName}</h1>
          <p className="office-tagline">{m.appTagline}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={<Download size={16} aria-hidden="true" />}
          onClick={() => void reaching(downloadAll)}
          // Also with nothing listed: the export holds records the app cannot read.
          disabled={documents === null}
          testId="download-all"
        >
          {m.downloadAll}
        </Button>
      </div>
      <p className="office-local" data-testid="local-only">
        <strong>{store.sharing ? m.onlyYouUnshared : m.onlyYou}.</strong>{' '}
        {host
          ? `${store.sharing ? m.hostedShares(host) : m.hostedOnly(host)} ${m.hostedOnlyMore}`
          : `${m.localOnly} ${m.localOnlyMore}`}
      </p>
      {unread && (
        <div className="office-conflict" role="alert" data-testid="unread">
          <div>
            <strong>{m.loadFailedTitle}</strong>
            <p>{m.loadFailedText}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refresh()} testId="list-again">
            {m.tryAgain}
          </Button>
        </div>
      )}
      {problem && (
        <p className="office-warning" role="alert">
          {problem}
        </p>
      )}
      <input
        ref={fileInput}
        type="file"
        accept=".cho,.crd,.chopro,.chordpro,.pro,.txt,text/plain"
        hidden
        aria-label={m.chordProFromFile}
        data-testid="chordpro-file"
        onChange={(event) => void onFile(event)}
      />
      <div className="office-shelves">
        {section('note')}
        {section('song')}
        {sharedShelf}
      </div>

      {asking?.what === 'share' && (
        <ShareDialog
          document={asking.document}
          onClose={() => {
            setAsking(null);
            void refresh();
          }}
        />
      )}

      {asking?.what === 'rename' && (
        <RenameDialog
          document={asking.document}
          onClose={() => setAsking(null)}
          onRename={(title) => void reaching(() => rename(asking.document, title))}
        />
      )}
      {asking?.what === 'delete' && (
        <Dialog
          isOpen
          role="alertdialog"
          size="sm"
          onClose={() => setAsking(null)}
          labels={{ close: m.close }}
        >
          <Dialog.Header>
            <Dialog.Heading>{m.deleteTitle(asking.document.title)}</Dialog.Heading>
          </Dialog.Header>
          <Dialog.Content>
            <p className="m-0">{host ? m.deleteTextAt(host) : m.deleteText}</p>
          </Dialog.Content>
          <Dialog.Footer>
            <Button variant="text" onClick={() => setAsking(null)}>
              {m.cancel}
            </Button>
            <Button
              variant="danger"
              onClick={() => void reaching(() => remove(asking.document))}
              testId="confirm-delete"
            >
              {m.deleteConfirm}
            </Button>
          </Dialog.Footer>
        </Dialog>
      )}
      {asking?.what === 'paste' && (
        <PasteSongDialog onClose={() => setAsking(null)} onCreate={createSong} />
      )}
      {asking?.what === 'notation' && (
        <Dialog isOpen size="sm" onClose={() => setAsking(null)} labels={{ close: m.close }}>
          <Dialog.Header>
            <Dialog.Heading>{m.importBTitle}</Dialog.Heading>
          </Dialog.Header>
          <Dialog.Content>
            <p className="m-0">{m.importBText}</p>
          </Dialog.Content>
          <Dialog.Footer>
            {(['english', 'nordic'] as const).map((notation) => (
              <Button
                key={notation}
                variant="outline"
                testId={`b-is-${notation}`}
                onClick={() => {
                  setAsking(null);
                  importSong(asking.text, notation);
                }}
              >
                {notation === 'english' ? m.importBEnglish : m.importBNordic}
              </Button>
            ))}
          </Dialog.Footer>
        </Dialog>
      )}
    </>
  );
}

function RenameDialog({
  document,
  onClose,
  onRename,
}: {
  document: DocumentSummary;
  onClose: () => void;
  onRename: (title: string) => void;
}): JSX.Element {
  const { m } = useLocale();
  const [title, setTitle] = useState(document.title);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onRename(title.trim());
  };
  return (
    <Dialog isOpen size="sm" onClose={onClose} labels={{ close: m.close }}>
      <form onSubmit={submit}>
        <Dialog.Header>
          <Dialog.Heading>{m.renameTitle}</Dialog.Heading>
        </Dialog.Header>
        <Dialog.Content>
          <label className="office-field">
            <span>{m.title}</span>
            <input
              value={title}
              autoFocus
              onFocus={(event) => event.target.select()}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={MAX_TITLE}
              data-testid="rename-title"
            />
          </label>
        </Dialog.Content>
        <Dialog.Footer>
          <Button variant="text" onClick={onClose}>
            {m.cancel}
          </Button>
          <Button variant="primary" type="submit" disabled={!title.trim()} testId="confirm-rename">
            {m.save}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  );
}

/** Small signs on one's own document that it is shared: with groups, by a public link. Each says so in words too. */
function ShareSigns({ document }: { document: DocumentSummary }): JSX.Element | null {
  const { m, locale } = useLocale();
  const groups = document.sharing?.groups ?? [];
  const link = document.sharing?.link === true;
  if (groups.length === 0 && !link) return null;
  const toGroups = m.sharedWithGroups(
    listOf(
      groups.map((group) => group.name),
      locale
    )
  );
  return (
    <span className="office-share-signs" data-testid="share-signs">
      {groups.length > 0 && (
        <span className="office-share-sign" title={toGroups} data-testid="sign-groups">
          <Users size={14} aria-hidden="true" />
          <span className="sr-only">{toGroups}</span>
        </span>
      )}
      {link && (
        <span className="office-share-sign" title={m.publicLinkOn} data-testid="sign-link">
          <LinkIcon size={14} aria-hidden="true" />
          <span className="sr-only">{m.publicLinkOn}</span>
        </span>
      )}
    </span>
  );
}
