import {
  CODE_BLOCKS_EXTENSION_NAME,
  readToolbarState,
  runToolbarItem,
  type ToolbarItem,
} from '@eventuras/scribo-core';
import {
  $getSelectedCodeLanguage,
  type CodeBlocksExtension,
  SET_CODE_LANGUAGE_COMMAND,
} from '@eventuras/scribo-core/extensions/code';
import { effect, getPeerDependencyFromEditor } from '@lexical/extension';
import type { HistoryExtension } from '@lexical/history';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $canShowPlaceholderCurry } from '@lexical/text';
import { type LexicalEditor, mergeRegister } from 'lexical';
import { type JSX, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';

const HISTORY_EXTENSION_NAME: (typeof HistoryExtension)['name'] = '@lexical/history/History';

/**
 * Calls `onChange` whenever something a toolbar shows may have changed: the
 * document or selection, whether the editor is editable, and whether there is
 * something to undo or redo.
 */
function subscribe(editor: LexicalEditor, onChange: () => void): () => void {
  const history = getPeerDependencyFromEditor<typeof HistoryExtension>(
    editor,
    HISTORY_EXTENSION_NAME
  );
  return mergeRegister(
    editor.registerUpdateListener(onChange),
    editor.registerEditableListener(onChange),
    history
      ? effect(() => {
          // Reading the signals subscribes the effect to them.
          void history.output.canUndo.value;
          void history.output.canRedo.value;
          onChange();
        })
      : () => {}
  );
}

/**
 * Reads a value from the editor and keeps it current. `read` must return a
 * primitive, or the same object while nothing changed, like a selector.
 */
function useEditorValue<T>(editor: LexicalEditor, read: (editor: LexicalEditor) => T): T {
  const [value, setValue] = useState(() => read(editor));
  useEffect(() => {
    const refresh = () => setValue(read(editor));
    refresh();
    return subscribe(editor, refresh);
  }, [editor, read]);
  return value;
}

export interface ToolbarEntry {
  item: ToolbarItem;
  /** Whether the item is on for the current selection. */
  active: boolean;
  /** Whether the item can be used now. False while the editor is read-only. */
  enabled: boolean;
  /** Dispatches the item's command. */
  run: () => void;
}

export interface ToolbarGroup {
  group: string;
  entries: ToolbarEntry[];
}

function readStateKey(editor: LexicalEditor): string {
  return readToolbarState(editor)
    .map(({ item, active, enabled }) => `${item.id}:${active ? 1 : 0}${enabled ? 1 : 0}`)
    .join(' ');
}

/**
 * The editor's toolbar items with their live state, in toolbar order. Use it
 * to render a toolbar with your own markup; {@link Toolbar} is a plain one.
 */
export function useToolbar(): ToolbarEntry[] {
  const [editor] = useLexicalComposerContext();
  // The key changes exactly when an item's state does, so the entries below
  // are rebuilt, and the component re-rendered, only then.
  const key = useEditorValue(editor, readStateKey);
  return useMemo(
    () =>
      readToolbarState(editor).map((state) => ({
        ...state,
        run: () => {
          runToolbarItem(editor, state.item);
        },
      })),
    [editor, key]
  );
}

/** Toolbar entries split into their groups, keeping the order. */
export function groupToolbarEntries(entries: ToolbarEntry[]): ToolbarGroup[] {
  const groups: ToolbarGroup[] = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    if (last && last.group === entry.item.group) {
      last.entries.push(entry);
    } else {
      groups.push({ group: entry.item.group, entries: [entry] });
    }
  }
  return groups;
}

export interface CodeLanguagePicker {
  /** The languages to offer, as `[value, label]` pairs. */
  options: ReadonlyArray<readonly [value: string, label: string]>;
  /** The language of the selected code block, normalised; empty when it has none. */
  value: string;
  /** The label of the selected code block's language. */
  label: string;
  /** Sets the language of the selected code block. */
  select: (language: string) => void;
  /** Whether the editor is editable, so the language can be changed. */
  editable: boolean;
}

function readEditable(editor: LexicalEditor): boolean {
  return editor.isEditable();
}

function readCodeLanguage(editor: LexicalEditor): string | null {
  return editor.getEditorState().read($getSelectedCodeLanguage, { editor });
}

/**
 * What a language picker needs while the selection is in a code block. Null
 * outside a code block, and null when the editor has no highlighter, because
 * then there are no languages to pick from.
 */
export function useCodeLanguage(): CodeLanguagePicker | null {
  const [editor] = useLexicalComposerContext();
  const language = useEditorValue(editor, readCodeLanguage);
  const editable = useEditorValue(editor, readEditable);
  const select = useCallback(
    (value: string) => {
      editor.dispatchCommand(SET_CODE_LANGUAGE_COMMAND, value);
    },
    [editor]
  );
  const codeBlocks = getPeerDependencyFromEditor<typeof CodeBlocksExtension>(
    editor,
    CODE_BLOCKS_EXTENSION_NAME
  );
  if (language === null || !codeBlocks || codeBlocks.output.languages.length === 0) {
    return null;
  }
  return {
    options: codeBlocks.output.languages,
    value: language,
    label: codeBlocks.output.getLanguageLabel(language),
    select,
    editable,
  };
}

export interface ToolbarProps {
  className?: string;
}

/**
 * A plain toolbar: one button per item, grouped, and a language select while
 * the selection is in a code block. It ships no CSS; the class names all start
 * with `scribo-`. For other markup, use {@link useToolbar}.
 */
export function Toolbar({ className = 'scribo-toolbar' }: ToolbarProps): JSX.Element {
  const groups = groupToolbarEntries(useToolbar());
  const codeLanguage = useCodeLanguage();
  return (
    <div className={className} role="toolbar">
      {groups.map(({ group, entries }) => (
        <div className="scribo-toolbar-group" data-group={group} key={group}>
          {entries.map(({ item, active, enabled, run }) => (
            <button
              type="button"
              key={item.id}
              className="scribo-toolbar-item"
              data-item={item.id}
              data-icon={item.icon}
              aria-pressed={item.$isActive ? active : undefined}
              disabled={!enabled}
              onClick={run}
            >
              {item.label}
            </button>
          ))}
        </div>
      ))}
      {codeLanguage && (
        <select
          className="scribo-toolbar-code-language"
          aria-label="Code language"
          value={codeLanguage.value}
          disabled={!codeLanguage.editable}
          onChange={(event) => codeLanguage.select(event.target.value)}
        >
          {!codeLanguage.options.some(([value]) => value === codeLanguage.value) && (
            <option value={codeLanguage.value}>{codeLanguage.label}</option>
          )}
          {codeLanguage.options.map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function readCanShowPlaceholder(editor: LexicalEditor): boolean {
  return editor.getEditorState().read($canShowPlaceholderCurry(editor.isComposing()), { editor });
}

/** Whether the editor is empty enough to show a placeholder. */
export function useCanShowPlaceholder(): boolean {
  const [editor] = useLexicalComposerContext();
  return useEditorValue(editor, readCanShowPlaceholder);
}

export interface PlaceholderProps {
  children: ReactNode;
  className?: string;
}

/** Shows its children while the editor is empty. Position it over the editable area with CSS. */
export function Placeholder({
  children,
  className = 'scribo-placeholder',
}: PlaceholderProps): JSX.Element | null {
  return useCanShowPlaceholder() ? <div className={className}>{children}</div> : null;
}
