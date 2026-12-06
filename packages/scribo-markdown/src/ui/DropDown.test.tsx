// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DropDown, { DropDownItem } from './DropDown.js';

afterEach(cleanup);

function renderDropDown(onPick: (name: string) => void = () => {}, strict = false) {
  const menu = (
    <DropDown buttonClassName="trigger" buttonLabel="Block" buttonAriaLabel="Block type">
      {['One', 'Two', 'Three'].map((name) => (
        <DropDownItem className="item" onClick={() => onPick(name)} key={name}>
          {name}
        </DropDownItem>
      ))}
      <DropDownItem className="item" disabled onClick={() => onPick('Four')}>
        Four
      </DropDownItem>
    </DropDown>
  );
  render(strict ? <StrictMode>{menu}</StrictMode> : menu);
  return screen.getByLabelText('Block type') as HTMLButtonElement;
}

async function press(key: string) {
  await act(async () => {
    fireEvent.keyDown(document.activeElement as Element, { key });
  });
}

async function click(element: Element) {
  await act(async () => {
    fireEvent.click(element);
  });
}

function focused(): string | null | undefined {
  return document.activeElement?.textContent;
}

describe('DropDown', () => {
  it('tells assistive technology that the button opens a menu', async () => {
    const trigger = renderDropDown();
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    await click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getAllByRole('menuitem')).toHaveLength(4);
    expect(trigger.getAttribute('aria-controls')).toBe(screen.getByRole('menu').id);
  });

  it('focuses the first item when it opens', async () => {
    await click(renderDropDown());

    expect(focused()).toBe('One');
  });

  it('moves with the arrow keys and wraps at both ends', async () => {
    await click(renderDropDown());

    await press('ArrowDown');
    expect(focused()).toBe('Two');
    await press('ArrowDown');
    await press('ArrowDown');
    expect(focused()).toBe('Four');
    await press('ArrowDown');
    expect(focused()).toBe('One');
    await press('ArrowUp');
    expect(focused()).toBe('Four');
    await press('ArrowUp');
    expect(focused()).toBe('Three');
  });

  it('moves one item at a time in strict mode', async () => {
    await click(renderDropDown(undefined, true));

    await press('ArrowDown');
    expect(focused()).toBe('Two');
    await press('ArrowDown');
    expect(focused()).toBe('Three');
  });

  it('jumps to the first and last item with Home and End', async () => {
    await click(renderDropDown());

    await press('End');
    expect(focused()).toBe('Four');
    await press('Home');
    expect(focused()).toBe('One');
  });

  it('follows focus that moved some other way, such as with the mouse', async () => {
    await click(renderDropDown());

    await act(async () => {
      screen.getByText('Three').focus();
    });
    await press('ArrowUp');
    expect(focused()).toBe('Two');
  });

  it.each(['ArrowDown', 'ArrowUp'])('opens from the button with %s', async (key) => {
    const trigger = renderDropDown();
    await act(async () => {
      trigger.focus();
    });

    await press(key);

    expect(focused()).toBe(key === 'ArrowDown' ? 'One' : 'Four');
  });

  it.each(['Escape', 'Tab'])('closes on %s and gives the button focus back', async (key) => {
    const trigger = renderDropDown();
    await click(trigger);

    await press(key);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes when an item is chosen and gives the button focus back', async () => {
    const onPick = vi.fn();
    const trigger = renderDropDown(onPick);
    await click(trigger);
    await press('ArrowDown');

    await click(document.activeElement as Element);

    expect(onPick).toHaveBeenCalledExactlyOnceWith('Two');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('leaves focus where the chosen item put it', async () => {
    const elsewhere = document.createElement('input');
    document.body.append(elsewhere);
    const trigger = renderDropDown(() => elsewhere.focus());
    await click(trigger);

    await click(screen.getByText('One'));

    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it('does not take focus when a click elsewhere closes it', async () => {
    const elsewhere = document.createElement('input');
    document.body.append(elsewhere);
    const trigger = renderDropDown();
    await click(trigger);

    await act(async () => {
      elsewhere.focus();
      fireEvent.click(elsewhere);
    });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it('keeps a disabled item reachable but does not run it', async () => {
    const onPick = vi.fn();
    await click(renderDropDown(onPick));
    await press('End');

    expect(document.activeElement?.getAttribute('aria-disabled')).toBe('true');
    await click(document.activeElement as Element);

    expect(onPick).not.toHaveBeenCalled();
  });
});
