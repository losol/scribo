// @vitest-environment jsdom
import type { ElementTransformer } from '@lexical/markdown';
import { type AnyLexicalExtension, createCommand } from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  BaseExtension,
  buildEditorFromExtensions,
  configExtension,
  declarePeerDependency,
  defineExtension,
  getPeerDependencyFromEditor,
  getToolbarItems,
  MARKDOWN_EXTENSION_NAME,
  TOOLBAR_EXTENSION_NAME,
  ToolbarExtension,
  toolbarItem,
  toolbarItems,
} from './index.js';
import {
  getMarkdownTransformers,
  MarkdownExtension,
  markdownTransformers,
} from './markdown/index.js';
import { buildEditor } from './testing/editor.js';

/**
 * The first thing the core has to prove: in every Lexical version its range
 * accepts (CI runs this on both ends), several extensions can each contribute
 * configuration to one shared extension, as peer dependencies, and the shared
 * extension sees all of it merged.
 */

function transformer(name: string): ElementTransformer {
  return {
    type: 'element',
    dependencies: [],
    regExp: new RegExp(`^${name} `),
    export: () => null,
    replace: () => {},
  };
}

const ONE = transformer('one');
const TWO = transformer('two');
const THREE = transformer('three');

const FIRST_COMMAND = createCommand<void>('FIRST');
const SECOND_COMMAND = createCommand<string>('SECOND');

const firstItem = toolbarItem({
  id: 'first',
  group: 'insert',
  label: 'First',
  command: FIRST_COMMAND,
});
const secondItem = toolbarItem({
  id: 'second',
  group: 'insert',
  label: 'Second',
  command: SECOND_COMMAND,
  payload: 'x',
});

// Contributes through the helpers.
const First = defineExtension({
  name: 'test/First',
  peerDependencies: [toolbarItems(firstItem), markdownTransformers(ONE)],
});

// Contributes with Lexical's own API and only the names, the way an extension
// does that must not load the Markdown entry at run time.
const Second = defineExtension({
  name: 'test/Second',
  peerDependencies: [
    declarePeerDependency<typeof ToolbarExtension>(TOOLBAR_EXTENSION_NAME, {
      items: [secondItem],
    }),
    declarePeerDependency<typeof MarkdownExtension>(MARKDOWN_EXTENSION_NAME, {
      transformers: [TWO, THREE],
    }),
  ],
});

function contributedIds(editor: Parameters<typeof getToolbarItems>[0]): string[] {
  return getToolbarItems(editor)
    .filter((item) => item.group === 'insert')
    .map((item) => item.id);
}

describe('the extension contract', () => {
  it("is Lexical's own extension API", () => {
    for (const fn of [defineExtension, configExtension, declarePeerDependency]) {
      expect(fn).toBeTypeOf('function');
    }
    expect(buildEditorFromExtensions).toBeTypeOf('function');
  });

  it('merges what several extensions contribute to one shared extension', () => {
    const editor = buildEditor(
      First,
      Second,
      ToolbarExtension,
      configExtension(MarkdownExtension, { stock: false })
    );

    expect(contributedIds(editor)).toEqual(['first', 'second']);
    expect(getMarkdownTransformers(editor)).toEqual([ONE, TWO, THREE]);
  });

  it('merges in the order of the dependencies, wherever the shared extension is listed', () => {
    const editor = buildEditor(
      configExtension(MarkdownExtension, { stock: false }),
      ToolbarExtension,
      Second,
      First
    );

    expect(contributedIds(editor)).toEqual(['second', 'first']);
    expect(getMarkdownTransformers(editor)).toEqual([TWO, THREE, ONE]);
  });

  it('also merges configuration given directly, after the contributions', () => {
    const editor = buildEditor(
      First,
      configExtension(MarkdownExtension, { stock: false, transformers: [THREE] })
    );

    expect(getMarkdownTransformers(editor)).toEqual([ONE, THREE]);
  });

  it('drops the contributions when the shared extension is not loaded', () => {
    const editor = buildEditor(BaseExtension, First, Second);

    expect(getToolbarItems(editor)).toEqual([]);
    expect(
      getPeerDependencyFromEditor<AnyLexicalExtension>(editor, TOOLBAR_EXTENSION_NAME)
    ).toBeUndefined();
    expect(
      getPeerDependencyFromEditor<AnyLexicalExtension>(editor, MARKDOWN_EXTENSION_NAME)
    ).toBeUndefined();
  });
});
