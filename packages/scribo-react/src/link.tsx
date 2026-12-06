import { $getSelectedNode } from '@eventuras/scribo-core';
import { TOGGLE_SELECTION_LINK_COMMAND } from '@eventuras/scribo-core/extensions/link';
import { getPeerDependencyFromEditor } from '@lexical/extension';
import {
  $createLinkNode,
  $isAutoLinkNode,
  $isLinkNode,
  type AutoLinkNode,
  LinkExtension,
  type LinkNode,
  TOGGLE_LINK_COMMAND,
} from '@lexical/link';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getNodeByKey,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  $setSelection,
  COMMAND_PRIORITY_LOW,
  FOCUS_COMMAND,
  type LexicalEditor,
  type LexicalNode,
  mergeRegister,
  type RangeSelection,
  type TextNode,
} from 'lexical';
import {
  type JSX,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useEditorValue } from './editor-value.js';

const WEB_SCHEMES = new Set(['http', 'https']);
const OTHER_SCHEMES = new Set(['mailto', 'tel']);
const SCHEME = /^([a-z][a-z0-9+.-]*):(.*)$/i;
const PORT_AND_REST = /^\d+(?:[/?#]|$)/;
const EMAIL = /^[^\s@/:?#]+@[^\s@/:?#]+\.[^\s@/:?#]+$/;

function hasWhitespaceOrControl(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    // C0 controls and the space, DEL and the C1 controls, then other whitespace.
    if (code <= 0x20 || (code >= 0x7f && code <= 0x9f) || /\s/.test(character)) {
      return true;
    }
  }
  return false;
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function webUrl(url: string): string | null {
  const parsed = parse(url);
  return parsed && WEB_SCHEMES.has(parsed.protocol.slice(0, -1)) && parsed.hostname !== ''
    ? url
    : null;
}

/**
 * The address to store for what someone typed, or null when it is not allowed.
 * It fails closed: only `http:`, `https:`, `mailto:` and `tel:` addresses pass.
 * Every other scheme (`javascript:`, `data:`, `file:` …), relative addresses
 * and anything with whitespace or control characters inside are rejected.
 *
 * Two things people type without a scheme are completed: `example.com/page`
 * becomes `https://example.com/page`, and `kari@example.com` becomes
 * `mailto:kari@example.com`.
 */
export function sanitizeLinkUrl(input: string): string | null {
  const value = input.trim();
  if (value === '' || hasWhitespaceOrControl(value)) {
    return null;
  }
  const scheme = SCHEME.exec(value);
  if (scheme) {
    const name = (scheme[1] ?? '').toLowerCase();
    const rest = scheme[2] ?? '';
    if (WEB_SCHEMES.has(name)) {
      return rest.startsWith('//') ? webUrl(value) : null;
    }
    if (OTHER_SCHEMES.has(name)) {
      return rest !== '' && parse(value) ? value : null;
    }
    // `example.com:8080/page` looks like a scheme but is a host and a port.
    if (!PORT_AND_REST.test(rest)) {
      return null;
    }
  }
  if (/^[/\\?#.]/.test(value)) {
    return null;
  }
  if (EMAIL.test(value)) {
    return `mailto:${value}`;
  }
  const url = webUrl(`https://${value}`);
  const hostname = url && parse(url)?.hostname;
  return hostname && (hostname.includes('.') || hostname === 'localhost') ? url : null;
}

/** An automatic link that was removed stays in the document, switched off: that is no link. */
function $isLink(node: LexicalNode | null): node is LinkNode {
  return $isLinkNode(node) && !($isAutoLinkNode(node) && node.getIsUnlinked());
}

/**
 * The link the selection is in. It looks at a trimmed copy, see
 * {@link $trimSelection}, so what is shown agrees with what saving and
 * removing act on, and the editor's own selection is left as it is.
 */
function $getLinkAt(selection: RangeSelection): LinkNode | null {
  const trimmed = selection.clone();
  $trimSelection(trimmed);
  const node = $getSelectedNode(trimmed);
  const parent = node.getParent();
  if ($isLink(parent)) {
    return parent;
  }
  return $isLink(node) ? node : null;
}

/** The text before or after a node on the same line, through the inline elements around them. */
function $getTextBeside(node: LexicalNode, before: boolean): TextNode | null {
  let current = node;
  let beside = before ? current.getPreviousSibling() : current.getNextSibling();
  while (beside === null) {
    const parent = current.getParent();
    if (parent === null || !parent.isInline()) {
      return null;
    }
    current = parent;
    beside = before ? current.getPreviousSibling() : current.getNextSibling();
  }
  if ($isElementNode(beside) && beside.isInline()) {
    beside = before ? beside.getLastDescendant() : beside.getFirstDescendant();
  }
  return $isTextNode(beside) ? beside : null;
}

/**
 * Moves an end of the selection that only touches a text, without covering
 * any of it, to the text beside it. Lexical would otherwise link that text's
 * link too, or bring back a removed automatic link there.
 */
function $trimSelection(selection: RangeSelection): void {
  if (selection.isCollapsed()) {
    return;
  }
  const [start, end] = selection.isBackward()
    ? [selection.focus, selection.anchor]
    : [selection.anchor, selection.focus];
  const first = start.getNode();
  if ($isTextNode(first) && start.offset === first.getTextContentSize()) {
    const next = $getTextBeside(first, false);
    if (next && !end.getNode().is(first)) {
      start.set(next.getKey(), 0, 'text');
    }
  }
  const last = end.getNode();
  if ($isTextNode(last) && end.offset === 0) {
    const previous = $getTextBeside(last, true);
    if (previous && !start.getNode().is(last)) {
      end.set(previous.getKey(), previous.getTextContentSize(), 'text');
    }
  }
}

/**
 * The removed automatic links the selection covers, which the editor shows as
 * no link. A caret counts as covering the one it is in; a selection that only
 * touches one at its edge does not.
 */
function $getRemovedAutoLinksIn(selection: RangeSelection): AutoLinkNode[] {
  const found = new Map<string, AutoLinkNode>();
  // Like Lexical's own link toggle, which splits the text at the edges too.
  const nodes = selection.isCollapsed() ? selection.getNodes() : selection.extract();
  for (const node of nodes) {
    for (const candidate of [node, ...node.getParents()]) {
      if ($isAutoLinkNode(candidate) && candidate.getIsUnlinked()) {
        found.set(candidate.getKey(), candidate);
      }
    }
  }
  return [...found.values()];
}

/** Whether the `validateUrl` of Lexical's `LinkExtension`, if any, accepts an address. */
function isAccepted(editor: LexicalEditor, url: string): boolean {
  const validateUrl = getPeerDependencyFromEditor<typeof LinkExtension>(
    editor,
    LinkExtension.name
  )?.output.validateUrl.peek();
  return validateUrl === undefined || validateUrl(url);
}

function $readLinkUrl(): string | null {
  const selection = $getSelection();
  return $isRangeSelection(selection) ? ($getLinkAt(selection)?.getURL() ?? null) : null;
}

function readLinkUrl(editor: LexicalEditor): string | null {
  return editor.getEditorState().read($readLinkUrl, { editor });
}

function readEditable(editor: LexicalEditor): boolean {
  return editor.isEditable();
}

/**
 * The selection to act on: the one kept from when editing began, because the
 * editor may have lost its own while the focus was in the address field, or
 * else the current one.
 */
function $useSelection(kept: RangeSelection | null): RangeSelection | null {
  if (
    kept &&
    $getNodeByKey(kept.anchor.key)?.isAttached() &&
    $getNodeByKey(kept.focus.key)?.isAttached()
  ) {
    const selection = kept.clone();
    $setSelection(selection);
    return selection;
  }
  const selection = $getSelection();
  return $isRangeSelection(selection) ? selection : null;
}

interface Editing {
  url: string;
  selection: RangeSelection;
}

export interface LinkEditorState {
  /**
   * The address of the link at the selection, or null when there is none.
   * While editing it is the address editing began with, empty for a new link.
   */
  url: string | null;
  /** Whether an address is being typed, see {@link LinkEditorState.edit}. */
  editing: boolean;
  /** Whether the editor is editable, so the link can be changed. */
  editable: boolean;
  /** Starts editing the link at the selection, or a new link for the selection. */
  edit: () => void;
  /** Stops editing without changing anything, and gives the focus back to the editor. */
  cancel: () => void;
  /**
   * Links the selection to an address, or changes the address of the link
   * there. With nothing selected, the address is inserted as the link's text.
   * Returns false, and changes nothing, when {@link sanitizeLinkUrl} or the
   * `validateUrl` of Lexical's `LinkExtension` rejects the address.
   */
  save: (url: string) => boolean;
  /** Removes the link at the selection and keeps its text. */
  remove: () => void;
}

/**
 * What a link editor needs: the link at the selection and ways to change it.
 * While it is mounted, the core's link toolbar item starts editing instead of
 * linking to the `defaultUrl` placeholder. {@link LinkEditor} is a plain one.
 */
export function useLinkEditor(): LinkEditorState {
  const [editor] = useLexicalComposerContext();
  const selectedUrl = useEditorValue(editor, readLinkUrl);
  const editable = useEditorValue(editor, readEditable);
  const [editing, setEditing] = useState<Editing | null>(null);
  // The callbacks read this, so they need not change when editing does.
  const editingRef = useRef(editing);
  editingRef.current = editing;
  // True while `change` moves the focus itself.
  const changingRef = useRef(false);

  const $edit = useCallback((): boolean => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) {
      return false;
    }
    setEditing({ url: $getLinkAt(selection)?.getURL() ?? '', selection: selection.clone() });
    return true;
  }, []);

  useEffect(
    () =>
      mergeRegister(
        editor.registerCommand(TOGGLE_SELECTION_LINK_COMMAND, $edit, COMMAND_PRIORITY_LOW),
        // Back in the text, the selection editing began with is out of date.
        editor.registerCommand(
          FOCUS_COMMAND,
          () => {
            if (!changingRef.current) {
              setEditing(null);
            }
            return false;
          },
          COMMAND_PRIORITY_LOW
        )
      ),
    [editor, $edit]
  );

  useEffect(() => {
    if (!editable) {
      setEditing(null);
    }
  }, [editable]);

  const edit = useCallback(() => {
    if (editor.isEditable()) {
      editor.getEditorState().read($edit, { editor });
    }
  }, [editor, $edit]);

  /**
   * Gives the focus back to the editor and runs `$change` on the selection.
   * Unless it returns true, the focus goes back to where it was.
   */
  const change = useCallback(
    ($change: (selection: RangeSelection) => boolean): boolean => {
      const root = editor.getRootElement();
      if (!root || !editor.isEditable()) {
        return false;
      }
      const kept = editingRef.current?.selection ?? null;
      const focused = root.ownerDocument.activeElement;
      let changed = false;
      changingRef.current = true;
      try {
        // Focus first: an update that sets the selection of an unfocused
        // editor makes the browser focus it in the middle of Lexical's commit.
        root.focus({ preventScroll: true });
        editor.update(
          () => {
            const selection = $useSelection(kept);
            changed = selection !== null && $change(selection);
          },
          { discrete: true }
        );
        if (changed) {
          setEditing(null);
        } else if (focused instanceof HTMLElement) {
          focused.focus({ preventScroll: true });
        }
      } finally {
        changingRef.current = false;
      }
      return changed;
    },
    [editor]
  );

  const cancel = useCallback(() => {
    if (editingRef.current) {
      change(() => true);
    }
  }, [change]);

  const save = useCallback(
    (input: string): boolean => {
      const url = sanitizeLinkUrl(input);
      // Asked before the document is touched, so a refusal leaves nothing behind.
      if (url === null || !isAccepted(editor, url)) {
        return false;
      }
      return change((selection) => {
        // An automatic link follows its text, and a removed one stays in the
        // document switched off. Either way a new address needs a real link.
        $trimSelection(selection);
        const link = $getLinkAt(selection);
        const removed = $getRemovedAutoLinksIn(selection);
        for (const autoLink of $isAutoLinkNode(link) ? [link, ...removed] : removed) {
          autoLink.replace(
            $createLinkNode(autoLink.getURL(), {
              rel: autoLink.getRel(),
              target: autoLink.getTarget(),
              title: autoLink.getTitle(),
            }),
            true
          );
        }
        const insertsText = link === null && removed.length === 0 && selection.isCollapsed();
        if (insertsText) {
          selection.insertText(url);
          selection.anchor.set(
            selection.focus.key,
            selection.focus.offset - url.length,
            selection.focus.type
          );
        }
        const saved = editor.dispatchCommand(TOGGLE_LINK_COMMAND, url);
        if (insertsText) {
          const inserted = $getSelection();
          if ($isRangeSelection(inserted) && !saved) {
            inserted.removeText();
          } else if ($isRangeSelection(inserted)) {
            // Leave the caret after the new link, ready to write on.
            inserted.anchor.set(inserted.focus.key, inserted.focus.offset, inserted.focus.type);
          }
        }
        return saved;
      });
    },
    [editor, change]
  );

  const remove = useCallback(() => {
    change((selection) => {
      $trimSelection(selection);
      return editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
    });
  }, [editor, change]);

  return {
    url: editing ? editing.url : selectedUrl,
    editing: editing !== null,
    editable,
    edit,
    cancel,
    save,
    remove,
  };
}

export interface LinkEditorLabels {
  /** The accessible name of the whole link editor. */
  title: string;
  /** The label of the address field. */
  url: string;
  save: string;
  cancel: string;
  edit: string;
  remove: string;
  /** Read before the address in the accessible name of the link that opens it. */
  open: string;
  /** Shown when the address is not allowed. */
  invalid: string;
}

export const DEFAULT_LINK_EDITOR_LABELS: LinkEditorLabels = {
  title: 'Link',
  url: 'Link address',
  save: 'Save',
  cancel: 'Cancel',
  edit: 'Edit link',
  remove: 'Remove link',
  open: 'Open link',
  invalid: 'Enter a web address, an e-mail address or a phone number (tel:).',
};

export interface LinkEditorProps {
  className?: string;
  /** Texts to show instead of the English ones. Those left out stay English. */
  labels?: Partial<LinkEditorLabels>;
}

/**
 * A plain link editor. With the selection in a link it shows the address, to
 * open in a new tab, with buttons to edit and remove it. The core's link
 * toolbar item, or the edit button, turns it into a labelled address field:
 * Enter saves, Escape cancels. It renders nothing otherwise.
 *
 * It ships no CSS and does not position itself; the class names all start
 * with `scribo-link-editor`. For other markup, use {@link useLinkEditor}.
 */
export function LinkEditor({
  className = 'scribo-link-editor',
  labels: overrides,
}: LinkEditorProps): JSX.Element | null {
  const labels = { ...DEFAULT_LINK_EDITOR_LABELS, ...overrides };
  const { url, editing, editable, edit, cancel, save, remove } = useLinkEditor();
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (editing) {
      setDraft(url ?? '');
      setInvalid(false);
    }
  }, [editing, url]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  if (url === null) {
    return null;
  }

  if (editing) {
    const submit = () => {
      if (!save(draft)) {
        setInvalid(true);
        // Also when the save button was used, so the address can be corrected.
        inputRef.current?.focus();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    };
    // Not a form: the editor often sits inside the app's own form, which a
    // form here could not be nested in and whose submit it must not set off.
    return (
      <div
        className={className}
        data-mode="edit"
        role="group"
        aria-label={labels.title}
        onKeyDown={onKeyDown}
      >
        <label className="scribo-link-editor-label" htmlFor={`${id}-url`}>
          {labels.url}
        </label>
        <input
          ref={inputRef}
          id={`${id}-url`}
          className="scribo-link-editor-input"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="https://"
          value={draft}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              // Enter in a text field would submit a form around the editor.
              event.preventDefault();
              submit();
            }
          }}
        />
        {invalid && (
          <p className="scribo-link-editor-error" id={`${id}-error`} role="alert">
            {labels.invalid}
          </p>
        )}
        <button type="button" className="scribo-link-editor-save" onClick={submit}>
          {labels.save}
        </button>
        <button type="button" className="scribo-link-editor-cancel" onClick={cancel}>
          {labels.cancel}
        </button>
      </div>
    );
  }

  // A stored address can come from anywhere, so it is checked like a typed one.
  const href = sanitizeLinkUrl(url);
  return (
    <div className={className} data-mode="view" role="group" aria-label={labels.title}>
      {href === null ? (
        <span className="scribo-link-editor-url">{url}</span>
      ) : (
        <a
          className="scribo-link-editor-url"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${labels.open}: ${url}`}
        >
          {url}
        </a>
      )}
      {editable && (
        <>
          <button type="button" className="scribo-link-editor-edit" onClick={edit}>
            {labels.edit}
          </button>
          <button type="button" className="scribo-link-editor-remove" onClick={remove}>
            {labels.remove}
          </button>
        </>
      )}
    </div>
  );
}
