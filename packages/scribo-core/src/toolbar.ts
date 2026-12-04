import { getPeerDependencyFromEditor } from '@lexical/extension';
import {
  type AnyLexicalExtension,
  declarePeerDependency,
  defineExtension,
  type LexicalCommand,
  type LexicalEditor,
  type NormalizedPeerDependency,
  safeCast,
} from 'lexical';
import { TOOLBAR_EXTENSION_NAME } from './names';

/**
 * One toolbar item, as data. It names a command and never holds the editor, so
 * any renderer (React, another framework, a native toolbar) can show it and
 * run it with `editor.dispatchCommand(item.command, item.payload)`.
 */
export interface ToolbarItem<Payload = any> {
  /** Unique among all items. A later item with the same id replaces the earlier one. */
  id: string;
  /** Items with the same group are shown together, see {@link ToolbarConfig.groups}. */
  group: string;
  /** Position inside the group, lowest first. Items with the same order keep the order they were contributed in. */
  order?: number;
  /** A human readable name. */
  label: string;
  /** An icon name. What it maps to (a class name, an SVG) is up to the renderer. */
  icon?: string;
  /** The command to dispatch when the item is chosen. */
  command: LexicalCommand<Payload>;
  /** The payload to dispatch the command with. */
  payload?: Payload;
  /** Whether the item is on for the current selection. Called inside an editor read. */
  $isActive?: () => boolean;
  /** Whether the item can be used now. Called inside an editor read. */
  $isEnabled?: () => boolean;
}

export interface ToolbarConfig {
  /** The items, in the order they were contributed. */
  items: ToolbarItem[];
  /** The order of the groups. Groups not listed come last, in the order they first appear. */
  groups: string[];
  /** Ids of contributed items to leave out. */
  hidden: string[];
}

export interface ToolbarOutput {
  /** The visible items, sorted by group, then `order`, then contribution order. */
  items: readonly ToolbarItem[];
}

export const DEFAULT_TOOLBAR_GROUPS = ['history', 'block', 'format', 'insert'];

function mergeItems(items: ToolbarItem[], added: ToolbarItem[]): ToolbarItem[] {
  const merged = [...items];
  for (const item of added) {
    const index = merged.findIndex((existing) => existing.id === item.id);
    if (index === -1) {
      merged.push(item);
    } else {
      merged[index] = item;
    }
  }
  return merged;
}

/** The visible items of a toolbar config, sorted the way {@link ToolbarOutput.items} is. */
export function sortToolbarItems(config: ToolbarConfig): ToolbarItem[] {
  const hidden = new Set(config.hidden);
  const groups = [...config.groups];
  const visible = config.items.filter((item) => !hidden.has(item.id));
  for (const item of visible) {
    if (!groups.includes(item.group)) {
      groups.push(item.group);
    }
  }
  // Array.prototype.sort is stable, so equal items keep their contribution order.
  return visible.sort(
    (a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || (a.order ?? 0) - (b.order ?? 0)
  );
}

/**
 * Collects the toolbar items that other extensions contribute. It renders
 * nothing: a renderer reads `output.items`, see `@eventuras/scribo-core/react`.
 *
 * Extensions contribute with {@link toolbarItems}, as a peer dependency, so an
 * editor without a toolbar simply never loads this extension.
 */
export const ToolbarExtension = defineExtension({
  name: TOOLBAR_EXTENSION_NAME,
  config: safeCast<ToolbarConfig>({
    items: [],
    groups: DEFAULT_TOOLBAR_GROUPS,
    hidden: [],
  }),
  mergeConfig(config, overrides) {
    return {
      items: overrides.items ? mergeItems(config.items, overrides.items) : config.items,
      groups: overrides.groups ?? config.groups,
      hidden: overrides.hidden ? [...config.hidden, ...overrides.hidden] : config.hidden,
    };
  },
  build(_editor, config): ToolbarOutput {
    return { items: sortToolbarItems(config) };
  },
});

/** Types an item's payload against its command. */
export function toolbarItem<Payload>(
  item: Omit<ToolbarItem<Payload>, 'payload'> & { payload?: NoInfer<Payload> }
): ToolbarItem<Payload> {
  return item;
}

/**
 * Contributes items to the toolbar. Put the result in an extension's
 * `peerDependencies`. It does nothing in an editor built without
 * {@link ToolbarExtension}.
 */
export function toolbarItems(
  ...items: ToolbarItem[]
): NormalizedPeerDependency<AnyLexicalExtension> {
  return declarePeerDependency<typeof ToolbarExtension>(TOOLBAR_EXTENSION_NAME, { items });
}

/** The toolbar items of an editor, or none when it has no {@link ToolbarExtension}. */
export function getToolbarItems(editor: LexicalEditor): readonly ToolbarItem[] {
  const toolbar = getPeerDependencyFromEditor<typeof ToolbarExtension>(
    editor,
    TOOLBAR_EXTENSION_NAME
  );
  return toolbar?.output.items ?? [];
}

export interface ToolbarItemState {
  item: ToolbarItem;
  active: boolean;
  enabled: boolean;
}

/**
 * Every item with whether it is active and enabled for the editor's current
 * state. Items are disabled while the editor is read-only.
 */
export function readToolbarState(editor: LexicalEditor): ToolbarItemState[] {
  const items = getToolbarItems(editor);
  const editable = editor.isEditable();
  return editor.getEditorState().read(
    () =>
      items.map((item) => ({
        item,
        active: item.$isActive?.() ?? false,
        enabled: editable && (item.$isEnabled?.() ?? true),
      })),
    { editor }
  );
}

/**
 * Dispatches an item's command with its payload, unless the item is disabled:
 * the editor is read-only or the item's `$isEnabled` says no.
 */
export function runToolbarItem(editor: LexicalEditor, item: ToolbarItem): boolean {
  const enabled =
    editor.isEditable() &&
    editor.getEditorState().read(() => item.$isEnabled?.() ?? true, { editor });
  if (!enabled) {
    return false;
  }
  return editor.dispatchCommand(item.command, item.payload);
}
