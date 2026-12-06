import { MARKDOWN_EXTENSION_NAME, type ToolbarItem, toolbarItems } from '@eventuras/scribo-core';
import type { MarkdownExtension } from '@eventuras/scribo-core/markdown';
import {
  type AnyLexicalExtension,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  declarePeerDependency,
  defineExtension,
  type LexicalCommand,
  mergeRegister,
} from 'lexical';
import type { ScriboPlugin } from '../types.js';

/**
 * Turns a `ScriboPlugin` object into a Lexical extension, so plugins written
 * for Scribo 0.10 keep working in an editor built from extensions.
 *
 * - `nodes` are registered.
 * - `transformers` are contributed to the Markdown extension. They come
 *   before the stock transformers, in plugin order, as before.
 * - Each of the `toolbarButtons` becomes a toolbar item in the `insert` group
 *   with a command of its own, whose handler calls the button's `onSelect`.
 * - `editorPlugins` are React components and stay with `MarkdownEditor`,
 *   which renders them inside the editor shell.
 *
 * A plugin that already is an extension (`plugin.extension`) is only wrapped,
 * so the wrapper's place among the dependencies decides the plugin's place in
 * the toolbar and among the transformers.
 *
 * @param index The plugin's position in the `plugins` prop. It is part of the
 * extension's name, because two plugins may share a `name`.
 */
export function scriboPluginExtension(plugin: ScriboPlugin, index = 0): AnyLexicalExtension {
  const name = `@eventuras/scribo-markdown/plugin/${index}/${plugin.name}`;

  if (plugin.extension) {
    return defineExtension({ name, dependencies: [plugin.extension] });
  }

  const buttons = (plugin.toolbarButtons ?? []).map((button) => ({
    button,
    command: createCommand(
      `SCRIBO_PLUGIN_BUTTON:${plugin.name}:${button.key}`
    ) as LexicalCommand<void>,
  }));
  // The ids are namespaced by the wrapper's name, so a 0.10 button keyed
  // like a built-in item (`bold`, `code`) does not replace it or vanish.
  const items: ToolbarItem[] = buttons.map(({ button, command }) => ({
    id: `${name}/${button.key}`,
    group: 'insert',
    label: button.label,
    icon: button.iconClass,
    command,
  }));

  return defineExtension({
    name,
    nodes: plugin.nodes ?? [],
    peerDependencies: [
      declarePeerDependency<typeof MarkdownExtension>(MARKDOWN_EXTENSION_NAME, {
        transformers: plugin.transformers ?? [],
      }),
      toolbarItems(...items),
    ],
    register(editor) {
      return mergeRegister(
        ...buttons.map(({ button, command }) =>
          editor.registerCommand(
            command,
            () => {
              button.onSelect(editor);
              return true;
            },
            COMMAND_PRIORITY_EDITOR
          )
        )
      );
    },
  });
}
