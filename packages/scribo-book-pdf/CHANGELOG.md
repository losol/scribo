# @eventuras/scribo-book-pdf

## 0.1.0

### Minor Changes

- [#88](https://github.com/losol/scribo/pull/88) [`cd82d7f`](https://github.com/losol/scribo/commit/cd82d7f8bdd6c492e66e7f8b28f32f46b2b0efbf) Thanks [@losolio](https://github.com/losolio)! - **A print file for a book.** The new `@eventuras/scribo-book-pdf` draws a book as the two files a printer takes: `renderPdf(book, options)` gives the inside pages as one PDF, a page each at trim plus bleed with TrimBox and BleedBox set, and the cover as another, one page of back, spine and front, with marks at the folds on request. It draws the core's print layout, so the lines break as they do on screen. The host hands in the photos' files (`imageBytes`: a JPEG goes in as the file it is, CMYK ones too; a PNG is taken) and the font files (TrueType, OpenType or WOFF), embedded as subsets. Colour is sRGB, or with `colour: 'cmyk'` the text and the paper's colour in CMYK, black as black ink alone, with the printer's numbers for a colour in `inks`; `outputIntent` writes an ICC profile into the files. `standard: 'pdfx4'` writes the files as PDF/X-4: the output intent is then required, text follows its profile's colours, an RGB photo is tagged with its profile (sRGB is built in; `rgbProfile` gives another), and the file carries the standard's metadata; `conforms` in the result says whether both files made it, and a file that falls short is made without the claim. No preflight tool has checked the PDF/X-4 files yet. A photo's pixels are never converted. What the files lack comes back as `warnings`. Built on `pdf-lib`; runs in a browser and on a server.
  
  `@eventuras/scribo-book-core`: a spine's text now keeps the safe distance from the head and the foot of the cover; it started at the very edge before.

### Patch Changes

- Updated dependencies [[`6df3117`](https://github.com/losol/scribo/commit/6df311784b6ec058a3aaddfd84406f3fea3acc61), [`cd82d7f`](https://github.com/losol/scribo/commit/cd82d7f8bdd6c492e66e7f8b28f32f46b2b0efbf), [`fa76c34`](https://github.com/losol/scribo/commit/fa76c346003e8213a16a38fefe33a93c467c8dd5), [`f4d362c`](https://github.com/losol/scribo/commit/f4d362ce130c129fbcf10e933a67ddcbd1b60543), [`679672f`](https://github.com/losol/scribo/commit/679672ff9ca8ff20c638ee9e30312ec82ac86834), [`a404a0d`](https://github.com/losol/scribo/commit/a404a0deaa15b02d7b96d2b5ea6e1f8e3bd077fb)]:
  - @eventuras/scribo-book-core@0.1.0
