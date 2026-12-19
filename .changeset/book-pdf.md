---
"@eventuras/scribo-book-pdf": minor
"@eventuras/scribo-book-core": patch
---

**A print file for a book.** The new `@eventuras/scribo-book-pdf` draws a book as the two files a printer takes: `renderPdf(book, options)` gives the inside pages as one PDF, a page each at trim plus bleed with TrimBox and BleedBox set, and the cover as another, one page of back, spine and front, with marks at the folds on request. It draws the core's print layout, so the lines break as they do on screen. The host hands in the photos' files (`imageBytes`: a JPEG goes in as the file it is, CMYK ones too; a PNG is taken) and the font files (TrueType, OpenType or WOFF), embedded as subsets. Colour is sRGB, or with `colour: 'cmyk'` the text and the paper's colour in CMYK, black as black ink alone, with the printer's numbers for a colour in `inks`; `outputIntent` writes an ICC profile into the files. Photos are never converted. What the files lack comes back as `warnings`. Built on `pdf-lib`; runs in a browser and on a server.

`@eventuras/scribo-book-core`: a spine's text now keeps the safe distance from the head and the foot of the cover; it started at the very edge before.
