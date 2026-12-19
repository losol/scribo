import { describe, expect, it, vi } from 'vitest';

import { type ClipboardAccess, canPaste, copyText, pasteText } from './clipboard';

/** A stand-in for `ClipboardItem`: keeps what it was given. */
class FakeItem {
  constructor(readonly items: Record<string, Promise<Blob>>) {}
}
const Item = FakeItem as unknown as ClipboardAccess['Item'];

describe('copyText', () => {
  it('writes text that is ready as a string', async () => {
    const writeText = vi.fn(async () => {});
    const write = vi.fn(async () => {});
    expect(await copyText('{title: Ferga}', { clipboard: { writeText, write }, Item })).toBe(true);
    expect(writeText).toHaveBeenCalledWith('{title: Ferga}');
    expect(write).not.toHaveBeenCalled();
  });

  it('hands text still being fetched to the clipboard at once, as a promise', async () => {
    const written: string[] = [];
    const write = vi.fn(async (items: ClipboardItem[]) => {
      const blob = await (items[0] as unknown as FakeItem).items['text/plain'];
      written.push(await blob!.text());
    });
    const writeText = vi.fn(async () => {});
    expect(
      await copyText(Promise.resolve('[G]Havna sover'), { clipboard: { write, writeText }, Item })
    ).toBe(true);
    expect(write).toHaveBeenCalledTimes(1);
    expect(written).toEqual(['[G]Havna sover']);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to writing the string where a ClipboardItem is refused', async () => {
    const write = vi.fn(async () => {
      throw new DOMException('No', 'NotAllowedError');
    });
    const writeText = vi.fn(async () => {});
    expect(
      await copyText(Promise.resolve('[D]kaia'), { clipboard: { write, writeText }, Item })
    ).toBe(true);
    expect(writeText).toHaveBeenCalledWith('[D]kaia');
  });

  it('says no when the clipboard refuses, when there is none, and when the text could not be fetched', async () => {
    const refuse = vi.fn(async () => {
      throw new DOMException('No', 'NotAllowedError');
    });
    expect(await copyText('x', { clipboard: { writeText: refuse } })).toBe(false);
    expect(await copyText('x', {})).toBe(false);
    const writeText = vi.fn(async () => {});
    expect(await copyText(Promise.reject(new Error('gone')), { clipboard: { writeText } })).toBe(
      false
    );
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe('pasteText', () => {
  it("gives the clipboard's text, or null when it may not be read", async () => {
    expect(await pasteText({ clipboard: { readText: async () => '[Am]Losvik' } })).toBe(
      '[Am]Losvik'
    );
    expect(
      await pasteText({
        clipboard: {
          readText: async () => {
            throw new DOMException('No', 'NotAllowedError');
          },
        },
      })
    ).toBeNull();
    expect(await pasteText({})).toBeNull();
  });

  it('is offered only where the browser can read the clipboard', () => {
    expect(canPaste({ clipboard: { readText: async () => '' } })).toBe(true);
    expect(canPaste({ clipboard: { writeText: async () => {} } })).toBe(false);
    expect(canPaste({})).toBe(false);
  });
});
