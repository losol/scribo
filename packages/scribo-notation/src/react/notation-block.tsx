import type { ViewKind } from '@eventuras/scribo-music-core/score';
import { $getNodeByKey, type LexicalEditor, type NodeKey, stopLexicalPropagation } from 'lexical';
import {
  type JSX,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { $selectNode } from '../commands.js';
import { closeNotationSource, getNotationEditingSignal, openNotationSource } from '../editing.js';
import { setNotationSource } from '../extension.js';
import { type NotationReading, notationFacts, readNotation } from '../source.js';
import { useEditable, useNodeSelected, useSignalValue } from './hooks.js';
import { type NotationLabels, useNotationLabels } from './labels.js';
import { ScoreView, type ScoreViewProps } from './score-view.js';

/**
 * The events Lexical listens for on its root element. A block's own controls
 * mark them as handled, so a key typed in the source field, or a click on a
 * button, is the control's and not the editor's: Enter would also add a
 * paragraph, Backspace delete the block and Ctrl+Z undo in the document. The
 * events still reach React and the page.
 */
const EDITOR_EVENTS = [
  'keydown',
  'keyup',
  'beforeinput',
  'input',
  'pointerdown',
  'click',
  'compositionstart',
  'compositionend',
  'cut',
  'copy',
  'paste',
  'dragstart',
  'dragover',
  'dragend',
  'drop',
] as const;

/** Keeps the editor from handling the events that start inside an element. */
function useOwnEvents(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    for (const name of EDITOR_EVENTS) element.addEventListener(name, stopLexicalPropagation);
    return () => {
      for (const name of EDITOR_EVENTS) element.removeEventListener(name, stopLexicalPropagation);
    };
  }, [ref]);
}

export interface NotationBlockProps {
  editor: LexicalEditor;
  nodeKey: NodeKey;
  /** The block's source, as written. */
  source: string;
  /** The view the block asks for, or null for the part's own. */
  view: ViewKind | null;
  labels?: Partial<NotationLabels>;
  /** Passed to the score: pixels a staff unit, and the bars a line (see `ScoreView`). */
  scale?: ScoreViewProps['scale'];
  fit?: ScoreViewProps['fit'];
}

/**
 * A notation block in the editor: the score drawn, or, for a source that does
 * not read, the source as it is and what is wrong with it. A click on it, its
 * Edit button, or Enter while the block is selected opens the source in a
 * field below a live preview; Escape, Ctrl+Enter or leaving the field writes
 * what was typed to the block, as one step of the history, and shows the
 * music again. So does opening another block, or making the editor read-only.
 */
export function NotationBlock({
  editor,
  nodeKey,
  source,
  view,
  labels: own,
  scale,
  fit,
}: NotationBlockProps): JSX.Element {
  const labels = useNotationLabels(own);
  const editable = useEditable(editor);
  const open = useSignalValue(getNotationEditingSignal(editor)) === nodeKey && editable;
  const selected = useNodeSelected(editor, nodeKey);
  const reading = useMemo(() => readNotation(source, view), [source, view]);
  const element = useRef<HTMLDivElement>(null);
  useOwnEvents(element);

  // After the field was left with a key, the block is selected and the editor
  // has the focus, so Enter opens it again and the arrow keys go on.
  const refocus = useRef(false);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    // A node selection has no place in the DOM, so editor.focus() would not
    // move the focus: the root element is focused itself.
    editor.getRootElement()?.focus({ preventScroll: true });
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (node) $selectNode(node);
    });
  }, [open, editor, nodeKey]);

  // What was typed and not yet written. The field can close without being
  // left or a key pressed: another block opened by command, or the editor made
  // read-only. Then the draft is written here, once the field is gone, as one
  // step of the history, as it would have been on leaving the field. An effect
  // on the change, not the field's unmount, so that React's strict mode, which
  // unmounts and mounts again, writes nothing.
  const pending = useRef<string | null>(null);
  useEffect(() => {
    if (open) return;
    const text = pending.current;
    if (text === null) return;
    pending.current = null;
    setNotationSource(editor, nodeKey, text);
  }, [open, editor, nodeKey]);

  const finish = (text: string, byKey: boolean) => {
    pending.current = null;
    setNotationSource(editor, nodeKey, text);
    refocus.current = byKey;
    closeNotationSource(editor, nodeKey);
  };

  return (
    <div
      ref={element}
      className="scribo-notation"
      role="group"
      aria-label={labels.block}
      data-state={reading.ok ? 'ok' : 'error'}
      data-editing={open || undefined}
      data-selected={(selected && !open) || undefined}
    >
      {open ? (
        <SourceField
          source={source}
          view={view}
          labels={labels}
          onDraft={(text) => {
            pending.current = text;
          }}
          onFinish={finish}
          scale={scale}
        />
      ) : (
        <>
          <div
            className="scribo-notation-picture"
            onClick={editable ? () => openNotationSource(editor, nodeKey) : undefined}
          >
            <Picture reading={reading} source={source} labels={labels} scale={scale} fit={fit} />
          </div>
          {editable && (
            <button
              type="button"
              className="scribo-notation-edit"
              onClick={() => openNotationSource(editor, nodeKey)}
            >
              {labels.edit}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** The score drawn, or the source and its mistake. */
function Picture({
  reading,
  source,
  labels,
  scale,
  fit,
}: {
  reading: NotationReading;
  source: string;
  labels: NotationLabels;
  scale?: ScoreViewProps['scale'];
  fit?: ScoreViewProps['fit'];
}): JSX.Element {
  if (reading.ok) {
    return (
      <ScoreView
        part={reading.part}
        view={reading.view}
        label={labels.describe(notationFacts(reading.part, reading.view))}
        scale={scale}
        fit={fit}
      />
    );
  }
  return (
    <div className="scribo-notation-broken">
      <pre className="scribo-notation-source">{source}</pre>
      <p className="scribo-notation-error">{labels.invalid(reading.message)}</p>
    </div>
  );
}

/** The source in a field, with the music it reads as drawn above it as it is typed. */
function SourceField({
  source,
  view,
  labels,
  onDraft,
  onFinish,
  scale,
}: {
  source: string;
  view: ViewKind | null;
  labels: NotationLabels;
  /** What is typed, as it is typed, for the block to write if the field closes another way. */
  onDraft: (text: string) => void;
  onFinish: (text: string, byKey: boolean) => void;
  scale?: ScoreViewProps['scale'];
}): JSX.Element {
  const [draft, setDraft] = useState(source);
  const reading = useMemo(() => readNotation(draft, view), [draft, view]);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // Finished once only: giving the focus back to the editor blurs the field.
  const done = useRef(false);
  const finish = useRef<(byKey: boolean) => void>(() => {});
  finish.current = (byKey: boolean) => {
    if (done.current) return;
    done.current = true;
    onFinish(field.current?.value ?? source, byKey);
  };

  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.focus();
    element.select();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
        event.preventDefault();
        finish.current(true);
      }
    };
    element.addEventListener('keydown', onKeyDown);
    return () => element.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="scribo-notation-source-editor">
      <div className="scribo-notation-preview">
        {reading.ok ? (
          <Picture reading={reading} source={draft} labels={labels} scale={scale} />
        ) : null}
      </div>
      <textarea
        ref={field}
        className="scribo-notation-field"
        aria-label={labels.source}
        aria-invalid={!reading.ok}
        aria-describedby={reading.ok ? hintId : `${errorId} ${hintId}`}
        value={draft}
        rows={Math.min(8, Math.max(2, draft.split('\n').length))}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(event) => {
          setDraft(event.target.value);
          onDraft(event.target.value);
        }}
        onBlur={() => finish.current(false)}
      />
      {!reading.ok && (
        <p className="scribo-notation-error" id={errorId}>
          {labels.invalid(reading.message)}
        </p>
      )}
      <p className="scribo-notation-hint" id={hintId}>
        {labels.sourceHint}
      </p>
    </div>
  );
}
