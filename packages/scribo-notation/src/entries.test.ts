// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as root from './index.js';
import { NOTATION_TRANSFORMER } from './markdown.js';

const PACKAGE = resolve(import.meta.dirname, '..');

/**
 * Markdown is an optional peer. A module the root or the React entry reaches
 * must not name these, not even for a type: the declarations of an entry are
 * read whole, and an app without `@lexical/markdown` would fail to compile.
 */
const MARKDOWN_MODULES = ['@lexical/markdown', '@eventuras/scribo-core/markdown'];

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1/g;

/**
 * The file a relative specifier names. A specifier ends in `.js`, which is
 * `.ts` or `.tsx` in the source and `.d.ts` in `dist`.
 */
function fileOf(from: string, specifier: string, suffixes: string[]): string {
  const base = resolve(dirname(from), specifier.replace(/\.js$/, ''));
  const found = suffixes.map((suffix) => base + suffix).find((path) => existsSync(path));
  if (!found) throw new Error(`${specifier}, imported by ${from}, was not found`);
  return found;
}

/** The modules outside the package that an entry names, through every file it reaches. */
function externalsOf(entry: string, suffixes: string[]): string[] {
  const seen = new Set<string>();
  const externals = new Set<string>();
  const queue = [resolve(PACKAGE, entry)];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    // Comments may show imports as examples; only the code counts.
    const code = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    for (const match of code.matchAll(SPECIFIER)) {
      const specifier = match[2] ?? '';
      if (specifier.startsWith('.')) queue.push(fileOf(file, specifier, suffixes));
      else externals.add(specifier);
    }
  }
  return [...externals].sort();
}

const SOURCE = ['.ts', '.tsx'];
const DECLARATIONS = ['.d.ts'];

describe('the entries and the optional Markdown peer', () => {
  it.each(['src/index.ts', 'src/react/index.ts'])(
    '%s reaches no Markdown module, not even for a type',
    (entry) => {
      const externals = externalsOf(entry, SOURCE);

      expect(externals.filter((name) => MARKDOWN_MODULES.includes(name))).toEqual([]);
    }
  );

  it('finds the Markdown types where they are, in the markdown entry', () => {
    expect(externalsOf('src/index.ts', SOURCE)).toContain('lexical');
    expect(externalsOf('src/markdown.ts', SOURCE)).toContain('@lexical/markdown');
  });

  it('has the transformer in the markdown entry only', () => {
    expect(NOTATION_TRANSFORMER.type).toBe('multiline-element');
    expect(Object.keys(root)).not.toContain('NOTATION_TRANSFORMER');

    const { exports } = JSON.parse(readFileSync(resolve(PACKAGE, 'package.json'), 'utf8'));
    expect(exports['./markdown']).toEqual({
      types: './dist/markdown.d.ts',
      default: './dist/markdown.js',
    });
  });

  // The declarations a consumer gets. Build first, then set the variable.
  it
    .runIf(process.env.SCRIBO_TEST_BUILT_PACKAGES)
    .each(['dist/index.d.ts', 'dist/react/index.d.ts'])(
    '%s reaches no Markdown module',
    (entry) => {
      const externals = externalsOf(entry, DECLARATIONS);

      expect(externals.filter((name) => MARKDOWN_MODULES.includes(name))).toEqual([]);
      expect(externalsOf('dist/markdown.d.ts', DECLARATIONS)).toContain('@lexical/markdown');
    }
  );
});

describe('what each entry needs', () => {
  it('has no score engine of its own: it takes the one of scribo-music-core', () => {
    const { exports, dependencies } = JSON.parse(
      readFileSync(resolve(PACKAGE, 'package.json'), 'utf8')
    );
    expect(Object.keys(exports)).toEqual(['.', './markdown', './react', './style.css']);
    expect(dependencies['@eventuras/scribo-music-core']).toBe('workspace:^');
    expect(existsSync(resolve(PACKAGE, 'src/score'))).toBe(false);
    // Nothing of the engine is passed on: an app imports it from the core.
    expect(Object.keys(root)).not.toContain('parsePart');
    for (const entry of ['src/index.ts', 'src/react/index.ts']) {
      const reached = externalsOf(entry, SOURCE).filter((name) => name.includes('music-core'));
      expect(reached).toEqual(['@eventuras/scribo-music-core/score']);
    }
  });

  it('keeps React out of the Lexical entry, and @lexical/react out of everything', () => {
    expect(externalsOf('src/index.ts', SOURCE).filter((name) => name.startsWith('react'))).toEqual(
      []
    );
    for (const entry of ['src/index.ts', 'src/react/index.ts', 'src/markdown.ts']) {
      expect(externalsOf(entry, SOURCE)).not.toContain('@lexical/react');
    }
    // An app that draws scores with no editor needs React and the package's own dependencies.
    const { dependencies, peerDependencies } = JSON.parse(
      readFileSync(resolve(PACKAGE, 'package.json'), 'utf8')
    );
    const installed = new Set([...Object.keys(dependencies), ...Object.keys(peerDependencies)]);
    for (const specifier of externalsOf('src/react/index.ts', SOURCE)) {
      // A package's name, without the subpath: `react/jsx-runtime` is react.
      const name = specifier.startsWith('@')
        ? specifier.split('/').slice(0, 2).join('/')
        : specifier.split('/')[0];
      expect(installed.has(name ?? ''), specifier).toBe(true);
    }
  });

  it('asks the app for every Lexical package in the range the core asks for', () => {
    const manifest = (path: string) => JSON.parse(readFileSync(resolve(PACKAGE, path), 'utf8'));
    const own = manifest('package.json');
    const core = manifest('../scribo-core/package.json');
    const lexical = (deps: Record<string, string> = {}) =>
      Object.entries(deps).filter(([name]) => name === 'lexical' || name.startsWith('@lexical/'));
    expect(lexical(own.dependencies)).toEqual([]);
    expect(lexical(own.peerDependencies).length).toBeGreaterThan(3);
    for (const [name, range] of lexical(own.peerDependencies)) {
      expect(range, name).toBe(core.peerDependencies.lexical);
    }
    for (const [name, version] of lexical(own.devDependencies)) {
      expect(version, name).toBe(core.devDependencies.lexical);
    }
  });

  it('prefixes every class and CSS variable of the stylesheet', () => {
    const css = readFileSync(resolve(PACKAGE, 'src/style.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      ''
    );
    const classes = [...css.matchAll(/\.([a-z][\w-]*)/g)].map((match) => match[1]);
    expect(classes.length).toBeGreaterThan(10);
    expect(classes.filter((name) => !name?.startsWith('scribo-notation'))).toEqual([]);
    const variables = [...css.matchAll(/--([\w-]+)/g)].map((match) => match[1]);
    expect(variables.filter((name) => !name?.startsWith('scribo-notation-'))).toEqual([]);
  });
});
