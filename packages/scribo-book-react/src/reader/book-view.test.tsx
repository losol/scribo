// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imageUrl, sampleBook } from '../testing/sample.js';
import { BookView } from './book-view.js';

afterEach(cleanup);

const book = sampleBook();
const view = () => screen.getByRole('group', { name: 'Summer' });
const position = () => document.querySelector('.scribo-book-position')?.textContent;

describe('BookView', () => {
  it('opens at the front cover, on the right, and turns with the buttons', () => {
    render(<BookView book={book} imageUrl={imageUrl} pages="spread" />);
    expect(view().getAttribute('data-at')).toBe('front');
    expect(position()).toBe('Front cover of 8');
    expect(screen.getByRole('button', { name: 'Previous' })).toHaveProperty('disabled', true);
    const stage = document.querySelector('.scribo-book-stage');
    expect(stage?.firstElementChild?.className).toBe('scribo-book-blank');
    expect(stage?.lastElementChild?.getAttribute('data-panel')).toBe('front');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(view().getAttribute('data-at')).toBe('p1');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(view().getAttribute('data-at')).toBe('p2-3');
    expect(position()).toBe('Page 2, Page 3 of 8');
    expect(document.querySelectorAll('.scribo-book-page')).toHaveLength(2);
  });

  it('turns with the keys, and stops at the ends', () => {
    const onAtChange = vi.fn();
    render(<BookView book={book} imageUrl={imageUrl} pages="spread" onAtChange={onAtChange} />);
    fireEvent.keyDown(view(), { key: 'ArrowLeft' });
    expect(onAtChange).not.toHaveBeenCalled();
    fireEvent.keyDown(view(), { key: 'End' });
    expect(view().getAttribute('data-at')).toBe('back');
    expect(onAtChange).toHaveBeenLastCalledWith('back', { key: 'back', kind: 'back', pages: [] });
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    fireEvent.keyDown(view(), { key: 'ArrowLeft' });
    expect(view().getAttribute('data-at')).toBe('p8');
    // The last page is a left page: it keeps its side.
    const stage = document.querySelector('.scribo-book-stage');
    expect(stage?.firstElementChild?.getAttribute('data-page')).toBe('8');
    expect(stage?.lastElementChild?.className).toBe('scribo-book-blank');
    fireEvent.keyDown(view(), { key: 'ArrowRight', ctrlKey: true });
    expect(view().getAttribute('data-at')).toBe('p8');
    fireEvent.keyDown(view(), { key: 'Home' });
    expect(view().getAttribute('data-at')).toBe('front');
  });

  it('names a photo across the fold once', () => {
    render(<BookView book={book} imageUrl={imageUrl} pages="spread" defaultAt="p4-5" />);
    const alts = [...document.querySelectorAll('img')].map((img) => img.getAttribute('alt'));
    expect(alts).toEqual(['The sea at dusk', '']);
  });

  it('shows one page at a time when asked, and keeps the place of an address in spreads', () => {
    render(<BookView book={book} imageUrl={imageUrl} pages="single" defaultAt="p4-5" />);
    expect(view().getAttribute('data-pages')).toBe('single');
    expect(view().getAttribute('data-at')).toBe('p4');
    expect(document.querySelectorAll('.scribo-book-page')).toHaveLength(1);
    expect(document.querySelector('.scribo-book-blank')).toBeNull();
  });

  it('follows the host where the host keeps the place', () => {
    const onAtChange = vi.fn();
    const { rerender } = render(
      <BookView book={book} imageUrl={imageUrl} pages="spread" at="p1" onAtChange={onAtChange} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onAtChange).toHaveBeenCalledWith('p2-3', expect.objectContaining({ pages: [2, 3] }));
    expect(view().getAttribute('data-at')).toBe('p1');
    rerender(
      <BookView book={book} imageUrl={imageUrl} pages="spread" at="p2-3" onAtChange={onAtChange} />
    );
    expect(view().getAttribute('data-at')).toBe('p2-3');
  });

  it("leaves out its buttons for a host with its own, and speaks the host's words", () => {
    render(<BookView book={book} imageUrl={imageUrl} pages="spread" controls={false} />);
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    render(
      <BookView
        book={book}
        imageUrl={imageUrl}
        pages="spread"
        labels={{ next: 'Neste', frontCover: 'Forside', position: (shown) => shown }}
      />
    );
    expect(screen.getByRole('button', { name: 'Neste' })).toBeTruthy();
    expect(position()).toBe('Forside');
    expect(document.querySelector('.scribo-book-cover')?.getAttribute('aria-label')).toBe(
      'Forside'
    );
  });
});
