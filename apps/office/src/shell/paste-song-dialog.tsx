import { Button } from '@eventuras/ratio-ui/core/Button';
import { Dialog } from '@eventuras/ratio-ui/layout/Dialog';
import { SongReader } from '@eventuras/scribo-chords/react';
import { DEFAULT_VIEW, type Notation, type Song } from '@eventuras/scribo-music-core/song';
import { type FormEvent, type JSX, useDeferredValue, useId, useMemo, useState } from 'react';

import { readPastedSong } from '../document/bodies';
import { useMessages } from '../messages';
import { canPaste, pasteText } from './clipboard';

/**
 * «Lim inn ChordPro»: a song pasted as ChordPro or as chords over lyrics,
 * with a preview of how it will look while it is typed or pasted, and a
 * plain line when there is no song in it. A bare B is asked about here, as
 * for a file; the answer goes with the text until the text changes.
 *
 * The clipboard is read only when its button is pressed; the field works
 * without it.
 */
export function PasteSongDialog({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (song: { title: string; song: Song }) => void;
}): JSX.Element {
  const m = useMessages();
  const [text, setText] = useState('');
  const [notation, setNotation] = useState<Notation | null>(null);
  const [clipboardFailed, setClipboardFailed] = useState(false);
  const fieldId = useId();
  const statusId = useId();
  // The preview follows the text without holding up typing in a long song.
  const shown = useDeferredValue(text);
  const read = useMemo(
    () => readPastedSong(shown, m.untitledSong, notation ?? undefined),
    [shown, m.untitledSong, notation]
  );

  const change = (next: string) => {
    setText(next);
    setNotation(null);
    setClipboardFailed(false);
  };

  const fromClipboard = async () => {
    const pasted = await pasteText();
    if (pasted === null) setClipboardFailed(true);
    else change(pasted);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // What is read from the text as it is now, not the deferred one.
    const now = readPastedSong(text, m.untitledSong, notation ?? undefined);
    if (now.ok) onCreate({ title: now.title, song: now.song });
  };

  const preview = read.ok ? read.song : read.reason === 'ambiguous-b' ? read.preview : null;
  // Shown as written: H where the text has H, B where it has B.
  const view = { ...DEFAULT_VIEW, notation: (read.ok ? read.notation : null) ?? 'english' };
  const status = read.ok ? 'song' : read.reason;

  return (
    <Dialog isOpen size="lg" onClose={onClose} labels={{ close: m.close }}>
      <form onSubmit={submit} className="office-paste" data-testid="paste-dialog">
        <Dialog.Header>
          <Dialog.Heading>{m.pasteTitle}</Dialog.Heading>
        </Dialog.Header>
        <Dialog.Content>
          <div className="office-paste-field">
            <label htmlFor={fieldId}>{m.pasteLabel}</label>
            <textarea
              id={fieldId}
              value={text}
              autoFocus
              rows={8}
              spellCheck={false}
              aria-describedby={statusId}
              onChange={(event) => change(event.target.value)}
              data-testid="paste-text"
            />
            {canPaste() && (
              <div>
                <Button
                  variant="text"
                  size="sm"
                  onClick={() => void fromClipboard()}
                  testId="paste-clipboard"
                >
                  {m.pasteFromClipboard}
                </Button>
              </div>
            )}
            {clipboardFailed && (
              <p className="office-hint" role="status">
                {m.pasteClipboardFailed}
              </p>
            )}
          </div>

          {/* Only the short verdict is announced, never the whole song at each key. */}
          <p id={statusId} className="office-hint" role="status" data-testid="paste-status">
            {read.ok === false && read.reason === 'no-song' ? m.pasteNoSong : ''}
          </p>
          {read.ok === false && read.reason === 'ambiguous-b' && (
            <div className="office-paste-question" data-testid="paste-b">
              <strong>{m.importBTitle}</strong>
              <p>{m.importBText}</p>
              <div className="office-paste-answers">
                {(['english', 'nordic'] as const).map((answer) => (
                  <Button
                    key={answer}
                    variant="outline"
                    size="sm"
                    testId={`paste-b-is-${answer}`}
                    onClick={() => setNotation(answer)}
                  >
                    {answer === 'english' ? m.importBEnglish : m.importBNordic}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <section
            className="office-paste-preview"
            aria-label={m.pastePreview}
            data-testid="paste-preview"
            data-status={status}
          >
            {preview && (
              <>
                <p className="office-paste-preview-label" aria-hidden="true">
                  {m.pastePreview}
                </p>
                <h3 className="office-paste-title" data-testid="paste-title">
                  {preview.title}
                </h3>
                <div className="office-sheet office-paste-sheet">
                  <SongReader song={preview} title={preview.title} view={view} header={false} />
                </div>
              </>
            )}
          </section>
        </Dialog.Content>
        <Dialog.Footer>
          <Button variant="text" onClick={onClose}>
            {m.cancel}
          </Button>
          <Button variant="primary" type="submit" disabled={!read.ok} testId="paste-create">
            {m.makeSong}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  );
}
