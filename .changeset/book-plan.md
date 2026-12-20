---
"@eventuras/scribo-book-core": minor
---

**A plan for a whole book.** `planBook`, at the new `./plan` entry, shares a pile of photos between sections and pages, and `planOps` sets the plan in a book by asking `suggestLayouts` for each page.

- A photo has `stars` (0 leaves it out, more gives it more of its page, 5 a page of its own), an optional `caption`, `tags`, and `whole`.
- Sections follow the dates: months, a run of busy days as one, and named events. With `order: 'mixed'` the tags named in `gather` each collect their photos from the whole book into one section; with `order: 'themes'` every tag is a section. A title made from dates is marked `guessed`.
- `density` (`airy`, `normal`, `dense`) or a number of `pages` to aim for decides how many photos share a page. Within a day wide photos go before tall ones, and no photo is left alone at the end of a section.
- `suggestLayouts` takes `whole` on a photo: its slot is cut to the photo's own shape and nothing of it is cropped.

Nothing is random: the same photos give the same plan. The plan fills inside pages only; the cover, and keeping a person's own texts when a book is planned again, are not built.
