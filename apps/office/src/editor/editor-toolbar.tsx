import { Link, Redo2, Undo2 } from '@eventuras/ratio-ui/icons';
import { groupToolbarEntries, useToolbar } from '@eventuras/scribo-react';
import type { JSX, ReactNode } from 'react';

import { type Messages, useMessages } from '../messages';

/** The name of each toolbar item the editors show, by the id the core gives it. */
function labels(m: Messages): Record<string, string> {
  return {
    undo: m.toolUndo,
    redo: m.toolRedo,
    paragraph: m.toolParagraph,
    h1: m.toolHeading1,
    h2: m.toolHeading2,
    bullet: m.toolBullet,
    number: m.toolNumber,
    check: m.toolCheck,
    link: m.toolLink,
    quote: m.toolQuote,
    bold: m.toolBold,
    italic: m.toolItalic,
    strikethrough: m.toolStrikethrough,
    chord: m.toolChord,
    verse: m.toolVerse,
    chorus: m.toolChorus,
    bridge: m.toolBridge,
  };
}

/** What is drawn on a button, where a short sign reads better than the name. */
const SIGNS: Record<string, ReactNode> = {
  undo: <Undo2 size={18} aria-hidden="true" />,
  redo: <Redo2 size={18} aria-hidden="true" />,
  paragraph: '¶',
  h1: 'H1',
  h2: 'H2',
  bullet: '• –',
  number: '1.',
  check: '☑',
  link: <Link size={18} aria-hidden="true" />,
  quote: '”',
  bold: <b>B</b>,
  italic: <i>I</i>,
  strikethrough: <s>S</s>,
};

/**
 * The editor's toolbar, drawn from the items the extensions contribute. The
 * core's items are data with English labels and no way to set them yet
 * (scribo issue #56), so the words come from the app's catalog by item id;
 * an item the catalog does not know keeps its own.
 */
export function EditorToolbar(): JSX.Element {
  const m = useMessages();
  const names = labels(m);
  const groups = groupToolbarEntries(useToolbar());
  return (
    <div className="office-toolbar" role="toolbar" aria-label={m.toolbar}>
      {groups.map(({ group, entries }) => (
        <span className="office-toolbar-group" key={group}>
          {entries.map(({ item, active, enabled, run }) => {
            const name = names[item.id] ?? item.label;
            const sign = SIGNS[item.id];
            return (
              <button
                key={item.id}
                type="button"
                data-item={item.id}
                aria-label={sign ? name : undefined}
                title={sign ? name : undefined}
                aria-pressed={active}
                disabled={!enabled}
                // Keep the caret where it is: the button must not take the focus.
                onMouseDown={(event) => event.preventDefault()}
                onClick={run}
              >
                {sign ?? name}
              </button>
            );
          })}
        </span>
      ))}
    </div>
  );
}
