import { Menu } from '@eventuras/ratio-ui/core/Menu';
import { SplitButton, type SplitButtonProps } from '@eventuras/ratio-ui/core/SplitButton';
import { ChevronDown, Copy, Download, ScrollText } from '@eventuras/ratio-ui/icons';
import { useToast } from '@eventuras/ratio-ui/toast';
import { type JSX, useEffect, useRef } from 'react';

import { useMessages } from '../messages';
import { copyText } from './clipboard';

/**
 * Ratio UI's `SplitButton`, with a name for its arrow. The arrow is React
 * Aria's menu trigger and takes no label of its own (Ratio UI 2.39), so it is
 * named here, on the element, once it is drawn. React does not manage the
 * attribute, so a render leaves it be.
 */
export function NamedSplitButton({
  menuLabel,
  ...props
}: SplitButtonProps & { menuLabel: string }): JSX.Element {
  const wrapper = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    wrapper.current?.querySelector('button[aria-haspopup]')?.setAttribute('aria-label', menuLabel);
  }, [menuLabel]);
  return (
    <span ref={wrapper} className="office-split">
      <SplitButton {...props} />
    </span>
  );
}

/** Copies a song's ChordPro, and says how it went in a toast: «Kopiert», or that it did not. */
export function useCopyChordPro(): (text: string | Promise<string>) => Promise<void> {
  const m = useMessages();
  const toast = useToast();
  return async (text) => {
    if (await copyText(text)) toast.success(m.copied, { expiresAfter: 3000 });
    else toast.error(m.copyFailed, { expiresAfter: 6000 });
  };
}

/** A song's page: «Kopier ChordPro», and under the arrow «Last ned ChordPro». */
export function SongChordProButton({
  chordPro,
  onDownload,
}: {
  chordPro: () => string;
  onDownload: () => void;
}): JSX.Element {
  const m = useMessages();
  const copy = useCopyChordPro();
  return (
    <NamedSplitButton
      variant="outline"
      size="sm"
      icon={<Copy size={16} aria-hidden="true" />}
      onClick={() => void copy(chordPro())}
      actions={[
        {
          id: 'download',
          label: m.downloadChordPro,
          icon: <Download size={16} aria-hidden="true" />,
          onClick: onDownload,
        },
      ]}
      menuLabel={m.chordProMore}
      testId="chordpro"
    >
      {m.copyChordPro}
    </NamedSplitButton>
  );
}

/**
 * A song's row in the list, where a split button does not fit on a phone:
 * one small button that opens a menu with the same two actions.
 */
export function SongChordProMenu({
  chordPro,
  onDownload,
}: {
  /** The song's ChordPro, read from the store when it is asked for. */
  chordPro: () => Promise<string>;
  onDownload: () => void;
}): JSX.Element {
  const m = useMessages();
  const copy = useCopyChordPro();
  return (
    <Menu placement="bottom end">
      <Menu.Trigger unstyled className="office-row-menu" testId="chordpro-menu">
        <ScrollText size={18} aria-hidden="true" />
        <ChevronDown size={12} aria-hidden="true" />
        <span className="sr-only">{m.chordProMenu}</span>
      </Menu.Trigger>
      <Menu.Button
        id="copy"
        icon={<Copy aria-hidden="true" />}
        onClick={() => void copy(chordPro())}
        testId="chordpro-copy"
      >
        {m.copyChordPro}
      </Menu.Button>
      <Menu.Button
        id="download"
        icon={<Download aria-hidden="true" />}
        onClick={onDownload}
        testId="chordpro-download"
      >
        {m.downloadChordPro}
      </Menu.Button>
    </Menu>
  );
}
