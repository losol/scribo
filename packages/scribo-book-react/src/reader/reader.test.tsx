import { layoutBook } from '@eventuras/scribo-book-core/layout';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { imageUrl, sampleBook } from '../testing/sample.js';
import { BookFlow, BookOutline, chapterId } from './book-flow.js';
import { BookCover, BookPage } from './book-page.js';
import { imageSources } from './images.js';
import { bookStops, stopIndex, stopOfPage } from './stops.js';

const book = sampleBook();
const layout = layoutBook(book, { target: 'screen' });

describe('imageSources', () => {
  it('offers the standard widths up to the photo, and the photo itself', () => {
    const small = imageSources({ id: 'a', width: 1000, height: 1500 }, imageUrl);
    expect(small.srcSet).toBe(
      '/img/a?w=320 320w, /img/a?w=640 640w, /img/a?w=960 960w, /img/a?w=1000 1000w'
    );
    expect(small.src).toBe('/img/a?w=1000');
    const large = imageSources({ id: 'b', width: 6000, height: 4000 }, imageUrl);
    expect(large.srcSet.split(', ').at(-1)).toBe('/img/b?w=3840 3840w');
    expect(large.src).toBe('/img/b?w=1280');
  });
});

describe('BookFlow', () => {
  const html = renderToStaticMarkup(<BookFlow book={book} imageUrl={imageUrl} />);

  it('is an article with the title, and the cover photo first', () => {
    expect(html).toMatch(/^<article class="scribo-book-flow" lang="en"><h1[^>]*>Summer<\/h1>/);
    expect(html.indexOf('alt="The sea at dusk"')).toBeLessThan(html.indexOf('<section'));
  });

  it('makes a chapter a section named by its heading, one level down', () => {
    const id = chapterId({ page: 'opening' });
    expect(id).toBe('scribo-book--opening');
    expect(html).toContain(
      `<section class="scribo-book-chapter" aria-labelledby="${id}"><h2 id="${id}" class="scribo-book-chapter-title">By the sea</h2>`
    );
    expect(html).toContain('<h3 class="scribo-book-heading">');
    expect(html).not.toContain('<h4');
  });

  it('draws a photo and its caption as one figure, with marks kept', () => {
    expect(html).toMatch(
      /<figure class="scribo-book-figure" data-photos="1"><img[^>]*alt="A boat at the quay"[^>]*\/><figcaption class="scribo-book-caption">.*The quay, .*<em>July<\/em>.*<\/figcaption><\/figure>/
    );
    // A photo nobody has described has an empty alt, so a screen reader passes it by.
    expect(html).toMatch(/<img[^>]*src="\/img\/ole\?w=1000"[^>]*alt=""/);
    expect(html).toMatch(/<img[^>]*srcSet="[^"]*640w[^"]*"[^>]*sizes="100vw"/);
  });

  it('sets a body text as paragraphs, with a link', () => {
    expect(html).toContain('<p class="scribo-book-paragraph"><span>It rained.</span></p>');
    expect(html).toContain('<a href="https://example.org/map">the map</a>');
  });

  it('follows no link that could run a script', () => {
    const risky = structuredClone(book);
    const spread = risky.spreads.find((one) => one.id === 's3');
    if (spread?.kind === 'pages' && spread.left) {
      spread.left.slots.body = {
        kind: 'text',
        markdown: '[click](javascript:alert(1)) [ok](/map)',
      };
    }
    const out = renderToStaticMarkup(<BookFlow book={risky} imageUrl={imageUrl} />);
    expect(out).not.toContain('javascript:');
    expect(out).toContain('click');
    expect(out).toContain('<a href="/map">ok</a>');
  });

  it('starts at another heading level, hides the title and marks pages when asked', () => {
    const out = renderToStaticMarkup(
      <BookFlow book={book} imageUrl={imageUrl} headingLevel={2} hideTitle pageBreaks />
    );
    expect(out).not.toContain('<h1');
    expect(out).not.toContain('scribo-book-title');
    expect(out).toContain('<h3 id="scribo-book--opening"');
    expect(out).toContain('<hr class="scribo-book-page-break" data-page="1" aria-label="Page 1"/>');
  });
});

describe('BookOutline', () => {
  it('links to the chapters of the flow', () => {
    const html = renderToStaticMarkup(<BookOutline book={book} pages />);
    expect(html).toBe(
      '<nav class="scribo-book-outline" aria-label="Contents"><ol><li><a href="#scribo-book--opening">By the sea</a> <span class="scribo-book-outline-page">page 1</span></li></ol></nav>'
    );
  });

  it("takes the host's addresses and words, and draws nothing with no chapters", () => {
    const html = renderToStaticMarkup(
      <BookOutline
        book={book}
        href={(entry) => `?page=${entry.page}`}
        labels={{ outline: 'Innhold' }}
      />
    );
    expect(html).toContain('aria-label="Innhold"');
    expect(html).toContain('href="?page=1"');
    const plain = { ...book };
    delete plain.opening;
    expect(renderToStaticMarkup(<BookOutline book={plain} />)).toBe('');
  });
});

describe('bookStops', () => {
  it('goes from cover to cover, with the first and last page alone', () => {
    expect(bookStops(layout, 'spread').map((stop) => stop.key)).toEqual([
      'front',
      'p1',
      'p2-3',
      'p4-5',
      'p6-7',
      'p8',
      'back',
    ]);
    expect(bookStops(layout, 'single')).toHaveLength(10);
  });

  it('finds a page, and keeps the place between the two ways of showing', () => {
    const spreads = bookStops(layout, 'spread');
    const singles = bookStops(layout, 'single');
    expect(stopOfPage(spreads, 5)?.key).toBe('p4-5');
    expect(stopIndex(singles, 'p4-5')).toBe(singles.findIndex((stop) => stop.key === 'p4'));
    expect(stopIndex(spreads, 'p5')).toBe(spreads.findIndex((stop) => stop.key === 'p4-5'));
    expect(stopIndex(spreads, 'nowhere')).toBe(0);
    expect(stopIndex(spreads, undefined)).toBe(0);
  });
});

describe('BookPage', () => {
  const page = (number: number) => {
    const found = layout.pages[number - 1];
    if (!found) throw new Error(`no page ${number}`);
    return found;
  };

  it("is a section named by its number, in the book's proportions and colours", () => {
    const html = renderToStaticMarkup(<BookPage book={book} page={page(1)} imageUrl={imageUrl} />);
    expect(html).toMatch(
      /^<section class="scribo-book-page" data-page="1" data-side="right" aria-label="Page 1" style="[^"]*aspect-ratio:210 \/ 210[^"]*container-type:inline-size;background:#ffffff;color:#1a1a1a/
    );
    // The title in the theme's face, its points as a share of the page's width.
    expect(html).toMatch(
      /<h2 class="scribo-book-text scribo-book-text-title" data-slot="title" style="position:absolute;[^"]*font-family:&quot;Source Serif 4&quot;, serif;font-size:7\.3915cqw;font-weight:700;line-height:8\.1307cqw;text-align:center;white-space:nowrap"/
    );
    // Set by the layout, in its words alone: one line, placed from the box's top.
    expect(html).toContain(
      '<span class="scribo-book-line" style="position:absolute;display:block;inset-block-start:0cqw;inset-inline-start:0;inline-size:100%">By the sea </span>'
    );
    expect(html).not.toContain('<strong>');
  });

  it('puts a photo and its caption in one figure, each in its place', () => {
    const html = renderToStaticMarkup(<BookPage book={book} page={page(2)} imageUrl={imageUrl} />);
    expect(html).toMatch(
      /<figure class="scribo-book-figure"[^>]*><div class="scribo-book-photo" data-slot="photo" style="position:absolute;left:[\d.]+%;top:[\d.]+%;width:[\d.]+%;height:[\d.]+%;overflow:hidden"><img[^>]*alt="A boat at the quay"[^>]*\/><\/div><figcaption class="scribo-book-text scribo-book-text-caption"/
    );
  });

  it('sets a heading one level under a title, and a body as paragraphs', () => {
    const html = renderToStaticMarkup(<BookPage book={book} page={page(6)} imageUrl={imageUrl} />);
    // A paragraph for each of the text's, its lines broken by the layout.
    const paragraphs = html.match(/<p style="margin:0">.*?<\/p>/g) ?? [];
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toContain('>It rained. </span>');
    expect(paragraphs[1]).toMatch(/inset-block-start:[1-9][\d.]*cqw[^>]*>We did not mind\./);
  });

  it('crops a photo across the fold on each page, and names it once', () => {
    const left = renderToStaticMarkup(<BookPage book={book} page={page(4)} imageUrl={imageUrl} />);
    const right = renderToStaticMarkup(
      <BookPage book={book} page={page(5)} imageUrl={imageUrl} continued={new Set(['s2#photo'])} />
    );
    expect(left).toContain('alt="The sea at dusk"');
    expect(right).toContain('alt=""');
    // The photo is wider than the page it shows on, and starts left of the right page.
    expect(left).toMatch(
      /<img[^>]*style="position:absolute;left:-1[\d.]*%;top:[^;]*;width:202[\d.]*%/
    );
    expect(right).toMatch(/<img[^>]*style="position:absolute;left:-101[\d.]*%/);
  });
});

describe('BookCover', () => {
  it('shows the front alone, without the spine and the back', () => {
    const html = renderToStaticMarkup(
      <BookCover book={book} cover={layout.cover} panel="front" imageUrl={imageUrl} />
    );
    expect(html).toMatch(
      /<section class="scribo-book-cover" data-panel="front" aria-label="Front cover"/
    );
    expect(html).toContain('data-slot="title"');
    expect(html).not.toContain('data-slot="spine"');
    expect(html).not.toContain('data-slot="blurb"');
  });

  it('shows the back alone, and the whole sheet with the spine turned', () => {
    const back = renderToStaticMarkup(
      <BookCover book={book} cover={layout.cover} panel="back" imageUrl={imageUrl} />
    );
    expect(back).toContain('aria-label="Back cover"');
    expect(back).toContain('data-slot="blurb"');
    expect(back).not.toContain('data-slot="title"');
    // With no printer the spine is a guess, too thin for its text: it shows none.
    const guessed = renderToStaticMarkup(
      <BookCover book={book} cover={layout.cover} panel="sheet" imageUrl={imageUrl} />
    );
    expect(guessed).not.toContain('data-slot="spine"');
    const printed = layoutBook(book, {
      target: 'screen',
      printer: {
        bleed: 3,
        safe: 10,
        minPpi: 300,
        pages: { min: 4, max: 200, multipleOf: 2 },
        spineWidth: () => 12,
        minSpineForText: 6,
      },
    });
    const sheet = renderToStaticMarkup(
      <BookCover book={book} cover={printed.cover} panel="sheet" imageUrl={imageUrl} />
    );
    expect(sheet).toMatch(/data-slot="spine" style="[^"]*writing-mode:vertical-rl/);
    expect(sheet).toContain('data-slot="title"');
    expect(sheet).toContain('data-slot="blurb"');
  });
});
