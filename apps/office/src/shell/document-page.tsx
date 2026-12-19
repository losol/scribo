import { Button } from '@eventuras/ratio-ui/core/Button';
import { EmptyState } from '@eventuras/ratio-ui/core/EmptyState';
import { type SaveState, SaveStatus } from '@eventuras/ratio-ui/core/SaveStatus';
import {
  ChevronLeft,
  Download,
  Link as LinkIcon,
  Lock,
  Send,
  Users,
} from '@eventuras/ratio-ui/icons';
import type { SerializedEditorState } from 'lexical';
import { type JSX, useCallback, useEffect, useRef, useState } from 'react';

import type { AutosaveState } from '../document/autosave';
import { fileName, noteMarkdown, songChordPro } from '../document/bodies';
import { browserDrafts, startFrom } from '../document/drafts';
import type { Sharing } from '../document/sharing';
import { MAX_TITLE } from '../document/title';
import { NoteEditor } from '../editor/note-editor';
import { formatWhen, listOf, useLocale } from '../messages';
import { isShared, type OfficeDocument, summaryOf } from '../store';
import { SongChordProButton } from './chordpro-actions';
import { downloadText } from './download';
import { useHostName } from './host-context';
import { ReadOnlyDocument } from './read-only-document';
import { documentHref, listHref, navigate, setLeaveGuard } from './route';
import { ShareDialog } from './share-dialog';
import { SongPage } from './song-page';
import { useStore } from './store-context';
import { useAutosave } from './use-autosave';

type Loaded =
  | { status: 'loading' }
  | { status: 'missing' }
  /** The store could not be reached. Nothing is known of the document, and its draft stays. */
  | { status: 'unreachable' }
  /** `restored`: the document is shown from the draft left when its page was last closed. */
  | { status: 'ready'; document: OfficeDocument; restored: boolean };

/** Loads a document from the store and shows its editor. */
export function DocumentPage({ id, fresh }: { id: string; fresh: boolean }): JSX.Element {
  const store = useStore();
  const { m } = useLocale();
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  // Raised to read the document from the store again, after a conflict.
  const [generation, setGeneration] = useState(0);

  const host = useHostName();

  useEffect(() => {
    let current = true;
    void store.get(id).then(
      (document) => {
        if (!current) return;
        const drafts = browserDrafts();
        if (!document) {
          drafts.clear(id);
          return setLoaded({ status: 'missing' });
        }
        // Someone else's, to read: no draft is kept or read for it.
        if (isShared(document)) return setLoaded({ status: 'ready', document, restored: false });
        const start = startFrom(document, drafts.read(id));
        if (!start.restored) drafts.clear(id);
        setLoaded({ status: 'ready', ...start });
      },
      () => {
        if (current) setLoaded({ status: 'unreachable' });
      }
    );
    return () => {
      current = false;
    };
  }, [store, id, generation]);

  if (loaded.status === 'loading') return <p className="office-loading" aria-busy="true" />;
  if (loaded.status === 'unreachable') {
    return (
      <EmptyState
        title={m.loadFailedTitle}
        description={m.loadFailedText}
        action={
          <Button
            variant="primary"
            testId="open-again"
            onClick={() => {
              setLoaded({ status: 'loading' });
              setGeneration((value) => value + 1);
            }}
          >
            {m.tryAgain}
          </Button>
        }
      />
    );
  }
  if (loaded.status === 'missing') {
    return (
      <EmptyState
        title={m.notFoundTitle}
        description={host ? m.notFoundTextAt : m.notFoundText}
        action={
          <Button variant="primary" onClick={() => navigate(listHref, { force: true })}>
            {m.back}
          </Button>
        }
      />
    );
  }
  if (isShared(loaded.document)) return <SharedDocument document={loaded.document} />;
  return (
    <DocumentEditor
      key={`${loaded.document.id}:${generation}:${loaded.document.revision}`}
      document={loaded.document}
      restored={loaded.restored}
      fresh={fresh}
      onReload={() => {
        setLoaded({ status: 'loading' });
        setGeneration((value) => value + 1);
      }}
    />
  );
}

/**
 * A document someone else has shared with a group the reader is in: theirs
 * to read, not to change. Whose it is and with whom, a download made in the
 * browser, and the document; no autosave, no draft.
 */
function SharedDocument({ document }: { document: OfficeDocument }): JSX.Element {
  const { m, locale } = useLocale();
  const song = document.kind === 'song';
  const download = () => {
    if (song) downloadText(fileName(document.title, 'cho'), songChordPro(document), 'text/plain');
    else downloadText(fileName(document.title, 'md'), noteMarkdown(document), 'text/markdown');
  };
  return (
    <article className="office-document" data-kind={document.kind} data-access="read">
      <div className="office-document-bar">
        <a className="office-back" href={listHref}>
          <ChevronLeft size={18} aria-hidden="true" />
          {m.sharedWithMe}
        </a>
        <span className="grow" />
        {song ? (
          <SongChordProButton chordPro={() => songChordPro(document)} onDownload={download} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            icon={<Download size={16} aria-hidden="true" />}
            onClick={download}
            testId="download"
          >
            Markdown
          </Button>
        )}
      </div>
      <p className="office-who-sees" data-testid="shared-by">
        <Users size={16} aria-hidden="true" />
        <span>
          {m.sharedBy(
            document.owner ?? '',
            listOf(
              (document.groups ?? []).map((group) => group.name),
              locale
            )
          )}
          . {m.readOnly} {m.changed(formatWhen(document.updatedAt, locale))}.
        </span>
      </p>
      <ReadOnlyDocument key={`${document.id}:${document.revision}`} document={document} />
    </article>
  );
}

/** The head's answer to «who sees this?», for one's own document: only them, the groups it is shared with, a public link. */
function WhoSees({ sharing }: { sharing: Sharing }): JSX.Element {
  const { m, locale } = useLocale();
  const groups = sharing.groups.filter((group) => group.shared).map((group) => group.name);
  const parts = [
    ...(groups.length > 0 ? [m.sharedWithGroups(listOf(groups, locale))] : []),
    ...(sharing.link ? [m.publicLinkOn] : []),
  ];
  const Icon = sharing.link ? LinkIcon : groups.length > 0 ? Users : Lock;
  return (
    <p className="office-who-sees" data-testid="who-sees">
      <Icon size={16} aria-hidden="true" />
      <span>{parts.length > 0 ? parts.join('. ') : m.onlyYouShort}</span>
    </p>
  );
}

function saveState(state: AutosaveState): SaveState {
  if (state.status === 'saved' || state.status === 'saving') return state.status;
  return 'error';
}

function DocumentEditor({
  document,
  restored,
  fresh,
  onReload,
}: {
  document: OfficeDocument;
  restored: boolean;
  fresh: boolean;
  onReload: () => void;
}): JSX.Element {
  const store = useStore();
  const { m, locale } = useLocale();
  const host = useHostName();
  const storageFailed = host ? m.storageFailedAt(host) : m.storageFailed;
  const { state, change, flush, clearDraft } = useAutosave(document);
  // Set when the page was asked to leave and could not save first.
  const [held, setHeld] = useState(false);
  const [problem, setProblem] = useState('');
  // What the title field holds, and the last title that was not empty.
  const [title, setTitle] = useState(document.title);
  const [kept, setKept] = useState(document.title);
  // What the page shows now, saved or not: the source for a save, an export and the song views.
  const shown = useRef({ title: document.title, body: document.body });
  const [body, setBody] = useState(document.body);
  // Who sees it, where the store can share: read when the page opens, and again when the dialog closes.
  const [sharing, setSharing] = useState<Sharing | null>(null);
  const [sharingOpen, setSharingOpen] = useState(false);
  const [sharingRead, setSharingRead] = useState(0);
  useEffect(() => {
    let current = true;
    store.sharing?.get(document.id).then(
      (read) => current && setSharing(read),
      () => current && setSharing(null)
    );
    return () => {
      current = false;
    };
  }, [store, document.id, sharingRead]);

  const onBody = useCallback(
    (next: SerializedEditorState) => {
      shown.current = { ...shown.current, body: next };
      setBody(next);
      change(shown.current);
    },
    [change]
  );
  const onTitle = (next: string) => {
    setTitle(next);
    // An empty title is not saved; the last one that was not stays.
    if (!next.trim()) return;
    setKept(next.trim());
    shown.current = { ...shown.current, title: next.trim() };
    change(shown.current);
  };

  // A draft is the page's own unsaved text: save it, as if it had just been typed.
  useEffect(() => {
    if (restored) change(shown.current);
  }, [restored, change]);

  // Leaving saves first. When that fails the page stays, with the text on it.
  useEffect(
    () =>
      setLeaveGuard(async () => {
        const allSaved = await flush();
        setHeld(!allSaved);
        return allSaved;
      }),
    [flush]
  );

  const download = () => {
    if (document.kind === 'song') {
      downloadText(fileName(shown.current.title, 'cho'), songChordPro(shown.current), 'text/plain');
    } else {
      downloadText(
        fileName(shown.current.title, 'md'),
        noteMarkdown(shown.current),
        'text/markdown'
      );
    }
  };

  const keepMineAsCopy = async () => {
    const made = await store.create({
      kind: document.kind,
      title: m.copyOf(shown.current.title),
      body: shown.current.body,
    });
    if (!made.ok) {
      // The text stays on the page, to try again or to download.
      setProblem(
        made.limit === 'size'
          ? m.tooLargeText
          : made.limit === 'count'
            ? m.tooManyText
            : storageFailed
      );
      return;
    }
    clearDraft();
    navigate(documentHref(made.document.id), { force: true });
  };

  const takeTheirs = () => {
    clearDraft();
    onReload();
  };

  const song = document.kind === 'song';
  return (
    <article className="office-document" data-kind={document.kind} data-revision={state.revision}>
      <div className="office-document-bar">
        <a className="office-back" href={listHref}>
          <ChevronLeft size={18} aria-hidden="true" />
          {song ? m.songbook : m.notes}
        </a>
        <span className="grow" />
        <SaveStatus
          status={saveState(state)}
          size="sm"
          savedAt={state.status === 'saved' ? formatWhen(state.updatedAt, locale) : undefined}
          labels={{ idle: m.saved, saved: m.saved, saving: m.saving, error: m.saveFailed }}
          testId="save-status"
          data-status={state.status}
        />
        {store.sharing && (
          <Button
            variant="outline"
            size="sm"
            icon={<Send size={16} aria-hidden="true" />}
            onClick={() => setSharingOpen(true)}
            testId="share"
          >
            {m.share}
          </Button>
        )}
        {song ? (
          <SongChordProButton chordPro={() => songChordPro(shown.current)} onDownload={download} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            icon={<Download size={16} aria-hidden="true" />}
            onClick={download}
            testId="download"
          >
            Markdown
          </Button>
        )}
      </div>
      {sharing && <WhoSees sharing={sharing} />}
      {sharingOpen && (
        <ShareDialog
          document={summaryOf({ ...document, title: kept })}
          onClose={() => {
            setSharingOpen(false);
            setSharingRead((value) => value + 1);
          }}
        />
      )}

      {state.status === 'conflict' && (
        <div className="office-conflict" role="alert" data-testid="conflict">
          <div>
            <strong>{m.conflictTitle}</strong>
            <p>{m.conflictText}</p>
          </div>
          <div className="office-conflict-actions">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void keepMineAsCopy()}
              testId="keep-mine"
            >
              {m.conflictKeepMine}
            </Button>
            <Button variant="primary" size="sm" onClick={takeTheirs} testId="take-theirs">
              {m.conflictTakeTheirs}
            </Button>
          </div>
        </div>
      )}
      {problem && (
        <p className="office-warning" role="alert">
          {problem}
        </p>
      )}
      {held && state.status !== 'saved' && (
        <div className="office-conflict" role="alert" data-testid="held">
          <p>{m.leaveUnsaved}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(listHref, { force: true })}
            testId="leave-anyway"
          >
            {m.leaveAnyway}
          </Button>
        </div>
      )}
      {state.status === 'error' && (
        <p className="office-warning" role="alert">
          {state.reason === 'not-found'
            ? host
              ? m.notFoundTextAt
              : m.notFoundText
            : state.limit === 'size'
              ? m.tooLargeText
              : host
                ? m.saveFailedTextAt(host)
                : m.saveFailedText}
        </p>
      )}

      <input
        className="office-title"
        aria-label={m.title}
        value={title}
        // biome-ignore lint/a11y/noAutofocus: a new document opens with its title selected, ready to be named
        autoFocus={fresh}
        onFocus={(event) => {
          if (fresh) event.target.select();
        }}
        onChange={(event) => onTitle(event.target.value)}
        onBlur={() => setTitle(kept)}
        maxLength={MAX_TITLE}
        data-testid="title"
      />

      {song ? (
        <SongPage title={kept} storedBody={document.body} body={body} onChange={onBody} />
      ) : (
        <NoteEditor body={document.body} onChange={onBody} />
      )}
    </article>
  );
}
