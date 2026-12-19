/** The parts of the browser's clipboard this app uses; handed in, so tests can stand in for it. */
export interface ClipboardAccess {
  clipboard?: {
    writeText?: (text: string) => Promise<void>;
    readText?: () => Promise<string>;
    write?: (items: ClipboardItem[]) => Promise<void>;
  };
  Item?: new (items: Record<string, Promise<Blob>>) => ClipboardItem;
}

/** The browser's own clipboard, where it has one. */
export function browserClipboard(): ClipboardAccess {
  if (typeof navigator === 'undefined') return {};
  return {
    clipboard: navigator.clipboard,
    Item: typeof ClipboardItem === 'undefined' ? undefined : ClipboardItem,
  };
}

/**
 * Puts text on the clipboard, and says whether it got there.
 *
 * Text still being fetched (a song from the list, read from the store) is
 * handed to the clipboard as a promise in a `ClipboardItem`, so the write
 * starts while the press is still the reader's: Safari refuses a write that
 * starts after an await. Where that is not taken, the text is awaited and
 * written as a string.
 */
export async function copyText(
  text: string | Promise<string>,
  access: ClipboardAccess = browserClipboard()
): Promise<boolean> {
  const { clipboard, Item } = access;
  if (!clipboard) return false;
  if (typeof text !== 'string' && clipboard.write && Item) {
    try {
      const blob = text.then((value) => new Blob([value], { type: 'text/plain' }));
      await clipboard.write([new Item({ 'text/plain': blob })]);
      return true;
    } catch {
      // Try the plain way below.
    }
  }
  if (!clipboard.writeText) return false;
  try {
    await clipboard.writeText(await text);
    return true;
  } catch {
    return false;
  }
}

/** The clipboard's text, or null where the browser has no way to read it or the reader says no. */
export async function pasteText(
  access: ClipboardAccess = browserClipboard()
): Promise<string | null> {
  if (!access.clipboard?.readText) return null;
  try {
    return await access.clipboard.readText();
  } catch {
    return null;
  }
}

/** Whether the browser can read the clipboard at all, to offer the button only then. */
export function canPaste(access: ClipboardAccess = browserClipboard()): boolean {
  return typeof access.clipboard?.readText === 'function';
}
