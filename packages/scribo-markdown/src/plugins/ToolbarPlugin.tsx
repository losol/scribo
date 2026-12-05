/**
 * Modified from the the work licensed under the MIT license below:
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 * Source: https://github.com/facebook/lexical/blob/main/packages/lexical-playground/src/plugins/ToolbarPlugin/index.tsx
 */

import { type ToolbarEntry, useCodeLanguage, useToolbar } from '@eventuras/scribo-react';
import { TOGGLE_LINK_COMMAND } from '@lexical/link';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useLexicalEditable } from '@lexical/react/useLexicalEditable';
import { COMMAND_PRIORITY_NORMAL, KEY_MODIFIER_COMMAND } from 'lexical';
import type { JSX } from 'react';
import { type Dispatch, useEffect, useRef, useSyncExternalStore } from 'react';
import DropDown, { DropDownItem } from '../ui/DropDown';
import { isApplePlatform } from '../utils/environment';
import { sanitizeUrl } from '../utils/url';

/**
 * The toolbar's items are data from the core's toolbar extension: what is in
 * the toolbar, in which order, what each item does and whether it is active.
 * This component only gives them Scribo's markup and class names, which
 * consumers style and which therefore stay as they were in 0.10.
 */

type ButtonText = Record<string, { title: string; ariaLabel: string }>;

/**
 * The tooltips and labels of the built-in buttons, with the shortcuts as they
 * are on the platform: Command on Apple's, where redo is also another key,
 * and Ctrl elsewhere.
 */
function buttonTexts(isApple: boolean): ButtonText {
  const mod = isApple ? '⌘' : 'Ctrl+';
  const redo = isApple ? '⇧⌘Z' : 'Ctrl+Y';
  return {
    undo: { title: `Undo (${mod}Z)`, ariaLabel: 'Undo' },
    redo: { title: `Redo (${redo})`, ariaLabel: 'Redo' },
    bold: {
      title: `Bold (${mod}B)`,
      ariaLabel: `Format text as bold. Shortcut: ${mod}B`,
    },
    italic: {
      title: `Italic (${mod}I)`,
      ariaLabel: `Format text as italics. Shortcut: ${mod}I`,
    },
  };
}

const BUTTON_TEXT = { apple: buttonTexts(true), other: buttonTexts(false) };

const subscribeToNothing = () => () => {};

/**
 * Whether to show Apple's shortcuts. False on the server and in the render
 * that hydrates its markup, so the two match; the platform is read right
 * after that.
 */
function useIsApplePlatform(): boolean {
  return useSyncExternalStore(subscribeToNothing, isApplePlatform, () => false);
}

/** The block menu's button names the bullet list differently from its menu item. */
const BLOCK_BUTTON_LABEL: Record<string, string> = {
  bullet: 'Bulleted List',
};

function buttonTextIn(
  texts: ButtonText,
  { item }: ToolbarEntry
): { title: string; ariaLabel: string } {
  return texts[item.id] ?? { title: item.label, ariaLabel: item.label };
}

function dropDownActiveClass(active: boolean) {
  if (active) return 'active dropdown-item-active';
  else return '';
}

function BlockFormatDropDown({
  entries,
  blockType,
  disabled = false,
}: Readonly<{
  entries: ToolbarEntry[];
  blockType: string;
  disabled?: boolean;
}>): JSX.Element {
  const current = entries.find(({ item }) => item.id === blockType);
  return (
    <DropDown
      disabled={disabled}
      buttonClassName="toolbar-item block-controls"
      buttonIconClassName={'icon block-type ' + blockType}
      buttonLabel={BLOCK_BUTTON_LABEL[blockType] ?? current?.item.label}
      buttonAriaLabel="Formatting options for text style"
    >
      {entries.map(({ item, enabled, run }) => (
        <DropDownItem
          className={'item ' + dropDownActiveClass(blockType === item.id)}
          disabled={!enabled}
          onClick={run}
          key={item.id}
        >
          <i className={'icon ' + item.icon} />
          <span className="text">{item.label}</span>
        </DropDownItem>
      ))}
    </DropDown>
  );
}

function Divider(): JSX.Element {
  return <div className="divider" />;
}

export default function ToolbarPlugin({
  setIsLinkEditMode,
}: Readonly<{
  setIsLinkEditMode: Dispatch<boolean>;
}>): JSX.Element {
  const [editor] = useLexicalComposerContext();
  const isEditable = useLexicalEditable();
  const entries = useToolbar();
  const codeLanguage = useCodeLanguage();
  const texts = useIsApplePlatform() ? BUTTON_TEXT.apple : BUTTON_TEXT.other;
  const buttonText = (entry: ToolbarEntry) => buttonTextIn(texts, entry);

  const inGroup = (group: string) => entries.filter(({ item }) => item.group === group);
  const history = inGroup('history');
  const blocks = inGroup('block');
  const formats = inGroup('format');
  const others = entries.filter(({ item }) => !['history', 'block', 'format'].includes(item.group));

  // The block menu shows the last block type it recognised: in a block that
  // has no item of its own, such as a callout, it keeps what it showed.
  const blockTypeRef = useRef('paragraph');
  const activeBlock = blocks.find(({ active }) => active);
  if (activeBlock) {
    blockTypeRef.current = activeBlock.item.id;
  }
  const blockType = blockTypeRef.current;

  const isLink = entries.some(({ item, active }) => item.id === 'link' && active);

  useEffect(() => {
    return editor.registerCommand(
      KEY_MODIFIER_COMMAND,
      (payload) => {
        const event: KeyboardEvent = payload;
        const { code, ctrlKey, metaKey } = event;

        // Ctrl+K or Command+K, whichever the platform uses: both are taken,
        // without asking which platform this is.
        if (code === 'KeyK' && (ctrlKey || metaKey)) {
          event.preventDefault();
          if (!isLink) {
            setIsLinkEditMode(true);
          } else {
            setIsLinkEditMode(false);
          }
          return editor.dispatchCommand(TOGGLE_LINK_COMMAND, sanitizeUrl('https://'));
        }
        return false;
      },
      COMMAND_PRIORITY_NORMAL
    );
  }, [editor, isLink, setIsLinkEditMode]);

  return (
    <div className="toolbar">
      {history.map((entry, index) => (
        <button
          disabled={!entry.enabled}
          onClick={entry.run}
          title={buttonText(entry).title}
          type="button"
          className={index === 0 ? 'toolbar-item spaced' : 'toolbar-item'}
          aria-label={buttonText(entry).ariaLabel}
          key={entry.item.id}
        >
          <i className={'format ' + entry.item.icon} />
        </button>
      ))}
      <Divider />
      {blocks.length > 0 && (
        <>
          <BlockFormatDropDown disabled={!isEditable} blockType={blockType} entries={blocks} />
          <Divider />
        </>
      )}
      {blockType === 'code' && codeLanguage ? (
        <DropDown
          disabled={!isEditable}
          buttonClassName="toolbar-item code-language"
          buttonLabel={codeLanguage.label}
          buttonAriaLabel="Select language"
        >
          {codeLanguage.options.map(([value, name]) => {
            return (
              <DropDownItem
                className={`item ${dropDownActiveClass(value === codeLanguage.value)}`}
                onClick={() => codeLanguage.select(value)}
                key={value}
              >
                <span className="text">{name}</span>
              </DropDownItem>
            );
          })}
        </DropDown>
      ) : (
        formats.map((entry) => (
          <button
            disabled={!entry.enabled}
            onClick={entry.run}
            className={'toolbar-item spaced ' + (entry.active ? 'active' : '')}
            title={buttonText(entry).title}
            type="button"
            aria-label={buttonText(entry).ariaLabel}
            key={entry.item.id}
          >
            <i className={'format ' + entry.item.icon} />
          </button>
        ))
      )}
      {others.length > 0 && (
        <>
          <Divider />
          {others.map((entry) => (
            <button
              type="button"
              key={entry.item.id}
              disabled={!entry.enabled}
              onClick={entry.run}
              className="toolbar-item"
              title={entry.item.label}
              aria-label={entry.item.label}
            >
              <i className={`icon ${entry.item.icon ?? 'bullet-list'}`} />
            </button>
          ))}
        </>
      )}
    </div>
  );
}
