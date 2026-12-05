---
"@eventuras/scribo-markdown": patch
---

Keyboard, accessibility and link fixes in the Markdown editor.

- The toolbar's menus work without a mouse: Arrow Down and Arrow Up open a menu from its button and wrap around inside it, Home and End go to the first and last item, and focus returns to the button when the menu closes, also after choosing an item. The menu has the `menu` and `menuitem` roles, and its button says whether it is open.
- The link editor's edit, remove, save and cancel controls are real `<button>` elements with names, so they can be reached and used from the keyboard. They keep their class names, but CSS that selects them as `div.link-edit` and so on has to drop the `div`.
- A schedule item can be reordered from the keyboard, with Arrow Up and Arrow Down on its handle.
- Tooltips show Command shortcuts on Apple platforms and Ctrl shortcuts elsewhere. The platform was hardcoded to "not Apple".
- URLs fail closed. Only complete `http:`, `https:`, `mailto:`, `tel:` and `sms:` URLs become links from the link editor or from a pasted URL; `javascript:` URLs and text that merely contains a URL were accepted before. `www.example.com` in the link editor is saved as `https://www.example.com`. An invalid URL leaves the link as it was and the link editor open, with the field marked invalid.
- Ctrl+click or Command+click on a link only opens a supported URL, and opens it with `noopener`. It passed any URL to `window.open` before.
- Leaving the link editor, by saving, cancelling or Escape, returns focus to the editor at the link.
