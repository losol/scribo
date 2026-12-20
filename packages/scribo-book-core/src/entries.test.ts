// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as book from './book/index.js';
import * as grid from './grid/index.js';
import * as root from './index.js';
import * as layout from './layout/index.js';
import * as plan from './plan/index.js';
import * as suggest from './suggest/index.js';
import * as templates from './templates/index.js';
import * as validate from './validate/index.js';

const PACKAGE = resolve(import.meta.dirname, '..');
const SRC = join(PACKAGE, 'src');
const ENTRIES = ['book', 'templates', 'grid', 'layout', 'validate', 'suggest', 'plan'];
const TEXT_SETTER = '@eventuras/ratio-ui-core/posters';

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1/g;

/** The code of a file, without its comments: they may show imports as examples. */
const codeOf = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const specifiersOf = (file: string) =>
  [...codeOf(file).matchAll(SPECIFIER)].map((match) => match[2] ?? '');

/** The file a relative specifier names: `.js` is `.ts` in the source. */
function fileOf(from: string, specifier: string): string {
  const path = resolve(dirname(from), specifier.replace(/\.js$/, '.ts'));
  if (!existsSync(path)) throw new Error(`${specifier}, imported by ${from}, was not found`);
  return path;
}

/** The package's own files an entry reaches, and the modules outside it that they name. */
function reachOf(entry: string) {
  const seen = new Set<string>();
  const externals = new Set<string>();
  const queue = [resolve(PACKAGE, entry)];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const specifier of specifiersOf(file)) {
      if (specifier.startsWith('.')) queue.push(fileOf(file, specifier));
      else externals.add(specifier);
    }
  }
  return {
    files: [...seen].map((file) => file.slice(PACKAGE.length + 1)),
    externals: [...externals],
  };
}

/** Every module the package ships: all of `src` but the tests and what only they use. */
function shipped(directory = SRC): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'testing' ? [] : shipped(path);
    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
  });
}

const named = (files: string[]) => files.map((file) => [file.slice(PACKAGE.length + 1), file]);

describe('a package in plain TypeScript', () => {
  it.each(named(shipped()))('%s imports only files of the package', (name, file) => {
    for (const specifier of specifiersOf(file)) {
      // The one module from outside: the code that sets text, and only where text is set.
      if (specifier === TEXT_SETTER) {
        expect(name).toBe('src/layout/set-text.ts');
        continue;
      }
      expect(specifier, `${specifier} is not a file of the package`).toMatch(
        /^\.\.?\/[\w-]+(\/[\w-]+)?\.js$/
      );
      expect(resolve(dirname(file), specifier).startsWith(SRC)).toBe(true);
    }
  });

  it.each(named(shipped()))('%s uses nothing of a browser or of Node', (_name, file) => {
    expect(codeOf(file)).not.toMatch(/\b(document|window|navigator|process|require)\b\s*[.(]/);
  });

  // Ratio UI's core is beta and says to pin, so the version is exact.
  it('depends on the text setter alone, at an exact version', () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf8'));
    expect(Object.keys(manifest.dependencies)).toEqual(['@eventuras/ratio-ui-core']);
    expect(manifest.dependencies['@eventuras/ratio-ui-core']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(manifest.peerDependencies).toBeUndefined();
    expect(manifest.optionalDependencies).toBeUndefined();
  });

  it('keeps the text setter out of the book and the templates', () => {
    for (const entry of ['book', 'templates', 'grid']) {
      expect(reachOf(`src/${entry}/index.ts`).externals).toEqual([]);
    }
    expect(reachOf('src/layout/index.ts').externals).toEqual([TEXT_SETTER]);
  });
});

describe('the entries', () => {
  it('has the root and one for each part, and ships only what is built', () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf8'));
    expect(Object.keys(manifest.exports)).toEqual(['.', ...ENTRIES.map((entry) => `./${entry}`)]);
    expect(manifest.files).toEqual(['dist', 'README.md', 'LICENSE.md', 'CHANGELOG.md']);
    expect(manifest.sideEffects).toBe(false);
  });

  it('keeps the layout and validation out of the book and the templates', () => {
    for (const entry of ['book', 'templates', 'grid']) {
      const files = reachOf(`src/${entry}/index.ts`).files;
      expect(files.filter((file) => /^src\/(layout|validate)\//.test(file))).toEqual([]);
    }
    const layoutFiles = reachOf('src/layout/index.ts').files;
    expect(layoutFiles.filter((file) => file.startsWith('src/validate/'))).toEqual([]);
  });

  it('ships nothing the tests alone use', () => {
    for (const entry of ['index.ts', ...ENTRIES.map((name) => `${name}/index.ts`)]) {
      const files = reachOf(`src/${entry}`).files;
      expect(files.filter((file) => file.startsWith('src/testing/'))).toEqual([]);
    }
  });

  it('has everything of every part in the root entry', () => {
    const parts = [book, templates, grid, layout, validate, suggest, plan];
    expect(Object.keys(root).sort()).toEqual(
      [...new Set(parts.flatMap((part) => Object.keys(part)))].sort()
    );
    expect(root.applyOp).toBe(book.applyOp);
    expect(root.layoutBook).toBe(layout.layoutBook);
    expect(root.validateBook).toBe(validate.validateBook);
    expect(root.BUILTIN_TEMPLATES).toBe(templates.BUILTIN_TEMPLATES);
  });
});
