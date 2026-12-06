import { describe, expect, it } from 'vitest';
import { LINK_PLACEHOLDER_URL, sanitizeUrl, validateUrl } from './url.js';

describe('sanitizeUrl', () => {
  it.each([
    'https://example.com/a?b=c#d',
    'http://example.com',
    'mailto:leo@example.com',
    'tel:+4712345678',
    'sms:+4712345678',
  ])('keeps the supported URL %s', (url) => {
    expect(sanitizeUrl(url)).toBe(url);
  });

  it.each(['/about', './page.html', '../up', '#section', '?page=2', 'page.html'])(
    'keeps the relative URL %s',
    (url) => {
      expect(sanitizeUrl(url)).toBe(url);
    }
  );

  it.each([
    'javascript:alert(1)',
    ' javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
  ])('blanks the unsupported URL %j', (url) => {
    expect(sanitizeUrl(url)).toBe('about:blank');
  });

  it.each(['https://', 'http://', 'https://[not-a-host', '//'])(
    'blanks %j, which cannot be parsed, instead of passing it through',
    (url) => {
      expect(sanitizeUrl(url)).toBe('about:blank');
    }
  );

  it('blanks an empty or blank string', () => {
    expect(sanitizeUrl('')).toBe('about:blank');
    expect(sanitizeUrl('   ')).toBe('about:blank');
  });
});

describe('validateUrl', () => {
  it.each([
    'https://example.com',
    'http://example.com/a?b=c#d',
    'https://www.example.com',
    'mailto:leo@example.com',
    'tel:+4712345678',
    'sms:+4712345678',
  ])('accepts %s', (url) => {
    expect(validateUrl(url)).toBe(true);
  });

  it('does not accept the placeholder of a new link', () => {
    expect(LINK_PLACEHOLDER_URL).toBe('https://');
    expect(validateUrl(LINK_PLACEHOLDER_URL)).toBe(false);
  });

  it.each([
    '',
    'https://',
    'http://',
    'https:/example.com',
    'https:example.com',
    'http:\\\\example.com',
    'mailto:',
    'tel:',
    'javascript:alert(1)',
    'javascript:alert(1)//www.example.com',
    'data:text/html,hello',
    'see https://example.com for more',
    'www.example.com',
    'example.com',
    '/about',
    'just some text',
  ])('rejects %j', (url) => {
    expect(validateUrl(url)).toBe(false);
  });
});
