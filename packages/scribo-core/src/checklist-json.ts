import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';

/**
 * Checklists on the JSON of a document, without an editor: for a reader that
 * shows a note and lets its items be ticked. This module imports only types,
 * so it loads no Lexical code.
 */

/** One item of a checklist in a document's JSON. */
export interface ChecklistItem {
  /** The item's position among all checklist items of the document, in document order, from 0. */
  index: number;
  checked: boolean;
  /** The item's own text, without the text of the lists nested under it. */
  text: string;
}

type JsonNode = SerializedLexicalNode & {
  children?: JsonNode[];
  listType?: string;
  checked?: boolean;
  text?: string;
};

function isList(node: JsonNode): boolean {
  return node.type === 'list';
}

/**
 * Whether the node is an item to tick: a list item directly in a checklist.
 * An item that only holds a nested list is the nesting itself, not an item.
 */
function isChecklistItem(node: JsonNode, parent: JsonNode): boolean {
  return (
    node.type === 'listitem' &&
    isList(parent) &&
    parent.listType === 'check' &&
    !(node.children?.[0] && isList(node.children[0]))
  );
}

function textOf(node: JsonNode): string {
  if (node.type === 'linebreak') {
    return '\n';
  }
  if (typeof node.text === 'string') {
    return node.text;
  }
  return (node.children ?? []).map((child) => (isList(child) ? '' : textOf(child))).join('');
}

/** The checklist items of a document's JSON, in document order. */
export function getChecklistItems(json: SerializedEditorState): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const visit = (node: JsonNode) => {
    for (const child of node.children ?? []) {
      if (isChecklistItem(child, node)) {
        items.push({ index: items.length, checked: child.checked === true, text: textOf(child) });
      }
      visit(child);
    }
  };
  visit(json.root);
  return items;
}

/**
 * Ticks or unticks one checklist item in a document's JSON, and returns the
 * new document. The input is not changed; the nodes on the way to the item are
 * copied and the rest is shared.
 *
 * `index` counts the checklist items in document order, as
 * {@link getChecklistItems} does. `checked` sets the item instead of flipping
 * it. A document with no such item is returned as it is.
 */
export function toggleChecklistItem<State extends SerializedEditorState>(
  json: State,
  index: number,
  checked?: boolean
): State {
  let seen = 0;
  // Returns the changed copy of the node, or null when the item is not in it.
  const visit = (node: JsonNode): JsonNode | null => {
    const children = node.children ?? [];
    for (const [position, child] of children.entries()) {
      let changed: JsonNode | null = null;
      if (isChecklistItem(child, node) && seen++ === index) {
        changed = { ...child, checked: checked ?? child.checked !== true };
      } else if (seen <= index) {
        changed = visit(child);
      }
      if (changed) {
        const copy = [...children];
        copy[position] = changed;
        return { ...node, children: copy };
      }
    }
    return null;
  };
  const root = visit(json.root);
  return root ? { ...json, root } : json;
}
