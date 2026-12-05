/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import { isDOMNode } from 'lexical';
import type { JSX } from 'react';
import * as React from 'react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * A menu button: a button that opens a menu of items, after the WAI-ARIA
 * pattern of that name.
 *
 * - The button opens the menu on click, Enter, Space, Arrow Down (focus on
 *   the first item) and Arrow Up (focus on the last).
 * - In the menu, Arrow Down and Arrow Up move between the items and wrap
 *   around, and Home and End go to the first and the last.
 * - Escape and Tab close the menu and give the button focus back. So does
 *   choosing an item, unless the item moved focus somewhere itself, as the
 *   toolbar's items do when they hand it to the editor.
 */

const DropDownContext = React.createContext<boolean>(false);

const dropDownPadding = 4;

const ITEM_SELECTOR = '[role="menuitem"]';

function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return menu ? [...menu.querySelectorAll<HTMLElement>(ITEM_SELECTOR)] : [];
}

export function DropDownItem({
  children,
  className,
  onClick,
  title,
  disabled = false,
}: Readonly<{
  children: React.ReactNode;
  className: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  title?: string;
  disabled?: boolean;
}>) {
  if (!React.useContext(DropDownContext)) {
    throw new Error('DropDownItem must be used within a DropDown');
  }

  return (
    // A disabled item stays focusable, so the menu's keyboard handling keeps
    // working when the first item is the disabled one; it just does nothing.
    // The items are out of the tab order: the arrow keys move between them,
    // and Tab leaves the menu.
    <button
      className={className}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      role="menuitem"
      tabIndex={-1}
      title={title}
      type="button"
    >
      {children}
    </button>
  );
}

function DropDownItems({
  children,
  dropDownRef,
  id,
  labelledBy,
  focusLast,
  onClose,
}: Readonly<{
  children: React.ReactNode;
  dropDownRef: React.RefObject<HTMLDivElement | null>;
  id: string;
  labelledBy: string;
  focusLast: boolean;
  onClose: () => void;
}>) {
  // The items are read from the DOM when they are needed, so the order is
  // always the order on screen, also when the items change while the menu is
  // open, and focus that moved some other way is where the arrow keys go on.
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const { key } = event;
    if (!['Escape', 'Tab', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) {
      return;
    }
    event.preventDefault();
    // Escape is for the menu alone, not for anything it sits in.
    event.stopPropagation();

    if (key === 'Escape' || key === 'Tab') {
      onClose();
      return;
    }

    const items = menuItems(event.currentTarget);
    if (items.length === 0) {
      return;
    }
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next: number;
    if (key === 'Home') {
      next = 0;
    } else if (key === 'End') {
      next = items.length - 1;
    } else if (key === 'ArrowDown') {
      next = current === -1 ? 0 : (current + 1) % items.length;
    } else {
      next = current <= 0 ? items.length - 1 : current - 1;
    }
    items[next]?.focus();
  };

  // Only when the menu opens: `focusLast` and the ref are the same for as
  // long as it is open.
  useEffect(() => {
    const items = menuItems(dropDownRef.current);
    items[focusLast ? items.length - 1 : 0]?.focus();
  }, [dropDownRef, focusLast]);

  return (
    <DropDownContext.Provider value={true}>
      <div
        className="dropdown"
        id={id}
        role="menu"
        aria-labelledby={labelledBy}
        ref={dropDownRef}
        onKeyDown={handleKeyDown}
      >
        {children}
      </div>
    </DropDownContext.Provider>
  );
}

export default function DropDown({
  disabled = false,
  buttonLabel,
  buttonAriaLabel,
  buttonClassName,
  buttonIconClassName,
  children,
  stopCloseOnClickSelf,
}: Readonly<{
  disabled?: boolean;
  buttonAriaLabel?: string;
  buttonClassName: string;
  buttonIconClassName?: string;
  buttonLabel?: string;
  children: ReactNode;
  stopCloseOnClickSelf?: boolean;
}>): JSX.Element {
  const dropDownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [showDropDown, setShowDropDown] = useState(false);
  const [focusLast, setFocusLast] = useState(false);
  const id = useId();
  const menuId = `${id}-menu`;
  const buttonId = `${id}-button`;

  const open = (last = false) => {
    setFocusLast(last);
    setShowDropDown(true);
  };

  const handleClose = () => {
    setShowDropDown(false);
    buttonRef.current?.focus();
  };

  const handleButtonKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open(event.key === 'ArrowUp');
    }
  };

  useEffect(() => {
    const button = buttonRef.current;
    const dropDown = dropDownRef.current;

    if (showDropDown && button !== null && dropDown !== null) {
      const { top, left } = button.getBoundingClientRect();
      dropDown.style.top = `${top + button.offsetHeight + dropDownPadding}px`;
      dropDown.style.left = `${Math.min(left, window.innerWidth - dropDown.offsetWidth - 20)}px`;
    }
  }, [showDropDown]);

  useEffect(() => {
    const button = buttonRef.current;

    if (button !== null && showDropDown) {
      const handle = (event: MouseEvent) => {
        const target = event.target;
        if (!isDOMNode(target)) {
          return;
        }
        const dropDown = dropDownRef.current;
        const inMenu = dropDown?.contains(target) ?? false;
        if (stopCloseOnClickSelf && inMenu) {
          return;
        }
        if (button.contains(target)) {
          return;
        }
        // An item was chosen and the menu goes away, taking the item that
        // had focus with it. Its own click handler has already run. If that
        // moved focus somewhere, it stays there; otherwise the button gets it
        // instead of the document losing it.
        const focusLeftInMenu = inMenu && (dropDown?.contains(document.activeElement) ?? false);
        setShowDropDown(false);
        if (focusLeftInMenu) {
          button.focus();
        }
      };
      document.addEventListener('click', handle);

      return () => {
        document.removeEventListener('click', handle);
      };
    }
  }, [showDropDown, stopCloseOnClickSelf]);

  useEffect(() => {
    const handleButtonPositionUpdate = () => {
      if (showDropDown) {
        const button = buttonRef.current;
        const dropDown = dropDownRef.current;
        if (button !== null && dropDown !== null) {
          const { top } = button.getBoundingClientRect();
          const newPosition = top + button.offsetHeight + dropDownPadding;
          if (newPosition !== dropDown.getBoundingClientRect().top) {
            dropDown.style.top = `${newPosition}px`;
          }
        }
      }
    };

    document.addEventListener('scroll', handleButtonPositionUpdate);

    return () => {
      document.removeEventListener('scroll', handleButtonPositionUpdate);
    };
  }, [showDropDown]);

  return (
    <>
      <button
        type="button"
        id={buttonId}
        disabled={disabled}
        aria-label={buttonAriaLabel || buttonLabel}
        aria-haspopup="menu"
        aria-expanded={showDropDown}
        aria-controls={showDropDown ? menuId : undefined}
        className={buttonClassName}
        onClick={() => (showDropDown ? setShowDropDown(false) : open())}
        onKeyDown={handleButtonKeyDown}
        ref={buttonRef}
      >
        {buttonIconClassName && <span className={buttonIconClassName} />}
        {buttonLabel && <span className="text dropdown-button-text">{buttonLabel}</span>}
        <i className="chevron-down" />
      </button>

      {showDropDown &&
        createPortal(
          <DropDownItems
            dropDownRef={dropDownRef}
            id={menuId}
            labelledBy={buttonId}
            focusLast={focusLast}
            onClose={handleClose}
          >
            {children}
          </DropDownItems>,
          document.body
        )}
    </>
  );
}
