import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The core is clean: no music, callout or schedule, nothing that belongs to
 * one app, no syntax highlighter and no React (that is `@eventuras/scribo-react`). These tests read the source and the
 * manifest, so a stray import fails here and not in a consumer's bundle.
 */

const FORBIDDEN =
  /callout|schedule|chord|music|song|prism|shiki|highlight\.js|eventuras|losvik|civitas|payload|yjs/i;

// `@lexical/code` is the deprecated aggregate that pulls in Prism; only
// `@lexical/code-core` is allowed.
const FORBIDDEN_PACKAGES = new Set(['@lexical/code', '@lexical/code-prism', '@lexical/code-shiki']);

const OWN_NAME = '@eventuras/scribo-core';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function importsOf(file: string): string[] {
  // Comments may show imports as examples; only the code counts.
  const source = file.replace(/\/\*[\s\S]*?\*\//g, '');
  const specifiers = source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g);
  return [...specifiers].map((match) => match[1] ?? '');
}

const root = join(import.meta.dirname, '..');
const files = sourceFiles(join(root, 'src')).filter((file) => !file.includes('/testing/'));

describe('the core is clean', () => {
  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(8);
  });

  it.each(files.map((file) => [file.slice(root.length + 1), file]))(
    '%s imports only Lexical and the core itself',
    (_name, file) => {
      for (const specifier of importsOf(readFileSync(file, 'utf8'))) {
        const allowed =
          specifier.startsWith('.') ||
          specifier === 'lexical' ||
          (specifier.startsWith('@lexical/') && !specifier.startsWith('@lexical/react'));
        expect(allowed, `${specifier} is not Lexical or a relative import`).toBe(true);
        expect(FORBIDDEN_PACKAGES.has(specifier), `${specifier} pulls in a highlighter`).toBe(
          false
        );
        expect(specifier).not.toMatch(FORBIDDEN);
      }
    }
  );

  it('brings nothing, and asks the app for Lexical in one range', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(manifest.dependencies ?? {}, 'Lexical is a peer, not a dependency').toEqual({});
    expect(manifest.optionalDependencies ?? {}).toEqual({});

    // The range every Scribo package asks for: `scripts/check-lexical.mjs`
    // holds the others to it.
    const range = manifest.peerDependencies.lexical;
    expect(range).toMatch(/^>=\d+\.\d+\.\d+ <\d+\.\d+\.\d+$/);
    for (const [name, asked] of Object.entries(manifest.peerDependencies as object)) {
      expect(name).not.toMatch(FORBIDDEN);
      expect(FORBIDDEN_PACKAGES.has(name)).toBe(false);
      expect(name, 'the core has no React').not.toMatch(/^(@lexical\/)?react(-dom)?$/);
      expect(name === 'lexical' || name.startsWith('@lexical/'), name).toBe(true);
      expect(asked, name).toBe(range);
      // The workspace develops against one version of everything it asks for.
      expect(manifest.devDependencies[name], name).toBe(manifest.devDependencies.lexical);
    }
    expect(manifest.peerDependenciesMeta).toEqual({ '@lexical/markdown': { optional: true } });
    expect(manifest.name).toBe(OWN_NAME);
  });
});
