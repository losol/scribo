---
"@eventuras/scribo-react": minor
---

Add a link editor: `LinkEditor`, with `useLinkEditor` for your own markup and `sanitizeLinkUrl`. With the selection in a link it shows the address, to open, edit or remove. The core's link toolbar item now asks for the address in a labelled field (Enter saves, Escape cancels) instead of linking to the `https://` placeholder, so apps no longer need to hide it. Only `http:`, `https:`, `mailto:` and `tel:` addresses are accepted; `javascript:`, `data:` and the rest are refused. All texts can be replaced through the `labels` prop.
