import * as markdown from '@eventuras/scribo-markdown';
import * as markdownCallout from '@eventuras/scribo-markdown/plugins/callout';
import * as markdownSchedule from '@eventuras/scribo-markdown/plugins/schedule';
import { describe, expect, it } from 'vitest';
import * as scribo from './index.js';
import * as callout from './plugins/callout.js';
import * as schedule from './plugins/schedule.js';

describe('@eventuras/scribo, the deprecated name', () => {
  it.each([
    ['the main entry', scribo, markdown],
    ['the callout plugin', callout, markdownCallout],
    ['the schedule plugin', schedule, markdownSchedule],
  ])('re-exports %s of @eventuras/scribo-markdown unchanged', (_, wrapper, original) => {
    expect(Object.keys(original).length).toBeGreaterThan(0);
    expect(Object.keys(wrapper).sort()).toEqual(Object.keys(original).sort());
    for (const key of Object.keys(original)) expect(wrapper[key]).toBe(original[key]);
  });

  it('points every export at a file it publishes', async () => {
    const { default: manifest } = await import('./package.json', { with: { type: 'json' } });
    const published = manifest.files;
    for (const target of Object.values(manifest.exports)) {
      for (const file of typeof target === 'string' ? [target] : Object.values(target)) {
        const path = file.replace(/^\.\//, '');
        expect(published.some((entry) => path === entry || path.startsWith(`${entry}/`))).toBe(
          true
        );
      }
    }
  });
});
