import { BaseExtension, ToolbarExtension } from '@eventuras/scribo-core';
import { HeadingExtension } from '@eventuras/scribo-core/extensions/heading';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { fractions, parsePart, partLength } from '@eventuras/scribo-music-core/score';
import { NotationReactExtension, type NoteMark, ScoreView } from '@eventuras/scribo-notation/react';
import { Toolbar } from '@eventuras/scribo-react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { defineExtension, type LexicalEditor } from 'lexical';
import { type JSX, useCallback, useEffect, useMemo, useRef, useState } from 'react';

/*
 * Every line of music on this page is made up for the demo. Do not put real
 * tunes or lyrics in this repository.
 */
const FENCE = '```';
const SAMPLE = [
  '# Notation in Scribo',
  'A block of music is written in a short text format and drawn as you read it. Click a block, or select it with the arrow keys and press Enter, to edit its source. Escape, or leaving the field, draws it again.',
  '## A line of rhythm',
  `${FENCE}notation\n4/4 | q q h | e e e e q rq | q. e h | w\n${FENCE}`,
  '## A melody on the staff',
  `${FENCE}notation\n3/4 K:1 | G4:q B4:q D5:q | C5:h B4:q | A4:q. G4:e F#4:q | G4:h.\n${FENCE}`,
  '## A bass line',
  `${FENCE}notation\n4/4 bass | C3:h G2:h | A2:q E2:q F2:h | G2:q B2:q D3:q G2:q | C3:w\n${FENCE}`,
  '## A melody read as rhythm',
  'The view can be asked for after the word notation.',
  `${FENCE}notation rhythm\n4/4 | E4:q G4:e G4:e A4:q G4:q | E4:h~ E4:q rq\n${FENCE}`,
  '## A block with a mistake',
  'The second bar is a beat short. The source is kept as it is, and the mistake is shown, until it is put right.',
  `${FENCE}notation\n4/4 | q q h | q q q | w\n${FENCE}`,
].join('\n\n');

const notationEditor = defineExtension({
  name: '@eventuras/scribo-notation/demo',
  dependencies: [
    BaseExtension,
    HeadingExtension,
    NotationReactExtension,
    ToolbarExtension,
    MarkdownExtension,
  ],
  $initialEditorState: (editor: LexicalEditor) => {
    importMarkdown(editor, SAMPLE);
  },
});

/** Tells the page the document as Markdown, after every change. */
function MarkdownOut({ onMarkdown }: { onMarkdown: (markdown: string) => void }): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    const read = () => onMarkdown(exportMarkdown(editor));
    read();
    return editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size > 0 || dirtyLeaves.size > 0) read();
    });
  }, [editor, onMarkdown]);
  return null;
}

const DRILL = parsePart('4/4 | q q e e q | h rq q');
const DRILL_MARKS = new Map<number, NoteMark>([
  [0, { tone: 'right', sign: '✓', label: 'On the beat' }],
  [1, { tone: 'near', sign: '‹', label: 'A little early' }],
  [2, { tone: 'wrong', sign: '○', label: 'Not played' }],
]);

/** `ScoreView` alone, with no editor: marks on judged notes and a playhead on a clock. */
function Drill(): JSX.Element {
  const [playing, setPlaying] = useState(false);
  const started = useRef(0);
  // Half a whole note a second: 120 quarters a minute.
  const length = fractions.toNumber(partLength(DRILL));
  const clock = useCallback(() => {
    const at = ((performance.now() - started.current) / 1000) * 0.5;
    return at > length ? null : at;
  }, [length]);
  useEffect(() => {
    if (!playing) return;
    started.current = performance.now();
    const stop = window.setTimeout(() => setPlaying(false), (length / 0.5) * 1000 + 200);
    return () => window.clearTimeout(stop);
  }, [playing, length]);
  return (
    <section className="demo-drill" aria-labelledby="drill-title">
      <div className="demo-drill-bar">
        <h2 id="drill-title">Without an editor</h2>
        <button
          type="button"
          className="demo-button"
          aria-pressed={playing}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? 'Stop' : 'Play the playhead'}
        </button>
      </div>
      <p className="demo-hint">
        <code>ScoreView</code> draws a part by itself, as a game would: marks on judged notes, with
        a sign and words as well as a colour, and a playhead that follows a clock.
      </p>
      <ScoreView
        part={DRILL}
        view="rhythm"
        label="Rhythm in 4/4, 2 bars, with three notes judged"
        marks={DRILL_MARKS}
        current={playing ? null : 3}
        clock={playing ? clock : null}
        fit={{ bars: 2, min: 1 }}
      />
    </section>
  );
}

export function App(): JSX.Element {
  const [markdown, setMarkdown] = useState('');
  const [editable, setEditable] = useState(true);
  const editorRef = useRef<LexicalEditor | null>(null);
  const onMarkdown = useCallback((next: string) => setMarkdown(next), []);
  const onEditor = useCallback((editor: LexicalEditor) => {
    editorRef.current = editor;
  }, []);
  const lines = useMemo(() => markdown.split('\n').length, [markdown]);

  return (
    <div className="demo-page">
      <header className="demo-bar">
        <h1>Scribo Notation</h1>
        <span className="demo-space" />
        <label className="demo-check">
          <input
            type="checkbox"
            checked={!editable}
            onChange={(event) => {
              setEditable(!event.target.checked);
              editorRef.current?.setEditable(!event.target.checked);
            }}
          />
          Read-only
        </label>
      </header>

      <main className="demo-sheet">
        <LexicalExtensionComposer extension={notationEditor} contentEditable={null}>
          <EditorRef onEditor={onEditor} />
          <MarkdownOut onMarkdown={onMarkdown} />
          <div className="demo-tools">
            <Toolbar />
          </div>
          <ContentEditable className="demo-editor" aria-label="Document" />
        </LexicalExtensionComposer>
      </main>

      <Drill />

      <details className="demo-stored">
        <summary>The document as Markdown ({lines} lines)</summary>
        <pre data-testid="markdown">{markdown}</pre>
      </details>
    </div>
  );
}

function EditorRef({ onEditor }: { onEditor: (editor: LexicalEditor) => void }): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    onEditor(editor);
  }, [editor, onEditor]);
  return null;
}
