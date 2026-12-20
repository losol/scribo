---
"@eventuras/scribo-book-core": minor
---

**A grid, blocks and suggested layouts.**

- A book can carry templates of its own, in `book.templates`: a layout made for one page of this book, stored with it so it is drawn the same everywhere. Every function that reads templates reads them, and two new operations change them: `addTemplate` (the same template again changes nothing; another under a taken id is refused) and `removeTemplate` (refused while the template is set).
- `gridTemplate`, at the new `./grid` entry, makes a template from blocks on a grid of 12 by 12 (24 columns for a spread): `photo`, `text`, `figure` (a photo with its caption) and `matrix` (photos in rows).
- `suggestLayouts`, at the new `./suggest` entry, takes the photos and texts for one page or one spread and returns several layouts, best first, each a template with its slots filled. Photos are seated in rows, columns, a grid, or one large with the rest beside it, and their edges are kept on as few lines as can be: a photo without a caption stops at the same line as the captioned one beside it; a photo may have a `caption` of its own, placed right under it as one figure, and one caption can serve all the photos; a title and a description go in a column or a band sized to what they need, the title close over the text it heads, or the title above the photos and the rest below. A photo's `weight` gives it more of the page. The score weighs crop, the match of area to weight, how much of the page is filled, how straight the lines are, the fold, and resolution; nothing is random. The list is short: four at most by default, no two alike, none far under the best. `suggestFor` suggests other layouts for what a place already holds, and `suggestionOps` gives the operations that set a suggestion.
- `templateArea` and `slotBox` are exported from `./layout`: where a template lies on a page, and a slot's box in millimetres.
- The standard theme no longer centres any text: `title` and `quote` start at the left, like the rest.
