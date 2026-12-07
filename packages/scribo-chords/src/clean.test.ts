import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The package has two layers, on the song model of
 * `@eventuras/scribo-music-core`, and the lower stays out of the upper:
 *
 * - `src` outside `src/react` is Lexical without React.
 * - `src/react` is the only place React is imported.
 *
 * These tests read the source and the manifest, so a stray import fails here
 * and not in the bundle of a consumer that renders on a server.
 */

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

interface Import {
  specifier: string;
  typeOnly: boolean;
}

function importsOf(file: string): Import[] {
  // Comments may show imports as examples; only the code counts.
  const source = file.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const statements = source.matchAll(
    /(?:^|\n)\s*(import|export)(\s+type)?\b[^'";]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g
  );
  return [...statements].map((match) => ({
    specifier: match[3] ?? match[4] ?? match[5] ?? '',
    typeOnly: Boolean(match[2]),
  }));
}

const root = join(import.meta.dirname, '..');
const src = join(root, 'src');
const named = (files: string[]) => files.map((file) => [file.slice(root.length + 1), file]);
// The demo and the test helpers are not shipped.
const shipped = sourceFiles(src).filter(
  (file) => !file.includes('/testing/') && !file.includes('/demo/')
);
const react = shipped.filter((file) => file.startsWith(join(src, 'react/')));
const lexical = shipped.filter((file) => !react.includes(file));

const isReact = (specifier: string) =>
  /^react(-dom)?(\/|$)/.test(specifier) || specifier.startsWith('@lexical/react');

describe('the layers of the package', () => {
  it('has source files in every layer', () => {
    expect(lexical.length).toBeGreaterThan(6);
    expect(react.length).toBeGreaterThan(6);
  });

  it('reads imports the way they are written', () => {
    const found = importsOf(
      [
        "import { a } from 'one';",
        "import type { B } from 'two';",
        "export { c } from './three';",
        "import {\n  d,\n  type E,\n} from 'four';",
        "const f = await import('five');",
        "import 'six';",
        "/* import { no } from 'comment'; */",
      ].join('\n')
    );
    expect(found).toEqual([
      { specifier: 'one', typeOnly: false },
      { specifier: 'two', typeOnly: true },
      { specifier: './three', typeOnly: false },
      { specifier: 'four', typeOnly: false },
      { specifier: 'five', typeOnly: false },
      { specifier: 'six', typeOnly: false },
    ]);
  });

  it.each(named(lexical))('%s imports no React', (_name, file) => {
    for (const { specifier, typeOnly } of importsOf(readFileSync(file, 'utf8'))) {
      expect(isReact(specifier), `${specifier} is React`).toBe(false);
      expect(specifier.startsWith('./react') || specifier.startsWith('../react')).toBe(false);
      const allowed =
        specifier.startsWith('.') ||
        specifier === 'lexical' ||
        specifier.startsWith('@lexical/') ||
        specifier === '@eventuras/scribo-core' ||
        specifier.startsWith('@eventuras/scribo-core/') ||
        specifier === '@eventuras/scribo-music-core/song';
      expect(allowed, `${specifier} is not Lexical, the cores or a relative import`).toBe(true);
      // `@lexical/markdown` is an optional peer: its types are used, and the
      // core's Markdown extension loads the package when an app has it.
      if (specifier === '@lexical/markdown' || specifier === '@eventuras/scribo-core/markdown') {
        expect(typeOnly, `${specifier} must be a type-only import`).toBe(true);
      }
    }
  });

  it.each(named(lexical))('%s touches no DOM when it is loaded', (_name, file) => {
    // Inside methods such as createDOM the document is fine; at the top level
    // of a module it would break an import on a server.
    const topLevel = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .split('\n')
      .filter((line) => /^\S/.test(line))
      .join('\n');
    expect(topLevel).not.toMatch(/\b(document|window|navigator)\./);
  });

  it.each(named(react))('%s imports only React, Lexical and the package', (_name, file) => {
    for (const { specifier } of importsOf(readFileSync(file, 'utf8'))) {
      const allowed =
        specifier.startsWith('.') ||
        specifier === 'react' ||
        specifier === 'lexical' ||
        specifier.startsWith('@lexical/') ||
        specifier === '@eventuras/scribo-core' ||
        specifier === '@eventuras/scribo-music-core/song';
      expect(allowed, `${specifier} is not allowed in the React entry`).toBe(true);
    }
  });

  it.each(named(shipped))('%s imports no stylesheet', (_name, file) => {
    for (const { specifier } of importsOf(readFileSync(file, 'utf8'))) {
      expect(specifier).not.toMatch(/\.css$/);
    }
  });
});

describe('the manifest', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

  const isLexical = (name: string) => name === 'lexical' || name.startsWith('@lexical/');
  const core = JSON.parse(readFileSync(join(root, '..', 'scribo-core', 'package.json'), 'utf8'));

  it('asks the app for Lexical in the range the core asks for', () => {
    const peers = Object.entries(manifest.peerDependencies).filter(([name]) => isLexical(name));
    expect(peers.length).toBeGreaterThan(3);
    for (const [name, range] of peers) expect(range, name).toBe(core.peerDependencies.lexical);
    for (const [name, version] of Object.entries(manifest.devDependencies)) {
      if (isLexical(name)) expect(version, name).toBe(core.devDependencies.lexical);
    }
  });

  it('depends on the cores and nothing else: the app brings Lexical and React', () => {
    expect(Object.keys(manifest.dependencies).sort()).toEqual([
      '@eventuras/scribo-core',
      '@eventuras/scribo-music-core',
    ]);
    expect(manifest.dependencies['@eventuras/scribo-core']).toBe('workspace:^');
    expect(manifest.dependencies['@eventuras/scribo-music-core']).toBe('workspace:^');
  });

  it('asks for React and Markdown as optional peers, and for the rest of Lexical as required', () => {
    const optional = ['@lexical/markdown', '@lexical/react', 'react', 'react-dom'];
    for (const name of Object.keys(manifest.peerDependencies)) {
      const meta = manifest.peerDependenciesMeta[name];
      if (optional.includes(name)) expect(meta, name).toEqual({ optional: true });
      else expect(isLexical(name) && meta === undefined, name).toBe(true);
    }
    for (const name of optional) expect(manifest.peerDependencies[name], name).toBeDefined();
  });

  it('imports no package the manifest does not name', () => {
    const known = new Set([
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ]);
    for (const file of shipped) {
      for (const { specifier } of importsOf(readFileSync(file, 'utf8'))) {
        if (specifier.startsWith('.')) continue;
        const name = specifier.startsWith('@')
          ? specifier.split('/').slice(0, 2).join('/')
          : specifier.split('/')[0];
        expect(known.has(name ?? ''), `${file} imports ${specifier}`).toBe(true);
      }
    }
  });

  it('exports the three entries and the stylesheet, and ships only what is built', () => {
    expect(Object.keys(manifest.exports)).toEqual(['.', './markdown', './react', './style.css']);
    expect(manifest.exports['.']).toEqual({
      types: './dist/index.d.ts',
      default: './dist/index.js',
    });
    expect(manifest.exports['./markdown'].default).toBe('./dist/markdown.js');
    expect(manifest.exports['./react'].default).toBe('./dist/react/index.js');
    expect(manifest.exports['./style.css']).toBe('./dist/style.css');
    expect(manifest.files).toEqual(['dist', 'README.md', 'LICENSE.md', 'CHANGELOG.md']);
    expect(manifest.sideEffects).toEqual(['**/*.css']);
  });

  it('prefixes every class of the stylesheet and of the source', () => {
    const css = readFileSync(join(src, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const classes = [...css.matchAll(/\.(-?[_a-zA-Z][\w-]*)(?=[^{}]*\{)/g)].map((m) => m[1] ?? '');
    expect(classes.length).toBeGreaterThan(40);
    for (const name of classes) expect(name).toMatch(/^scribo-chords-/);
    const variables = [...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1] ?? '');
    for (const name of variables) expect(name).toMatch(/^--scribo-chords-/);

    // Every class the source gives an element is styled or at least prefixed.
    for (const file of shipped) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/className\s*=\s*["'`]([^"'`]+)["'`]/g)) {
        for (const name of (match[1] ?? '').split(/\s+/)) {
          if (!name.includes('${')) expect(name, file).toMatch(/^scribo-chords-/);
        }
      }
    }
  });
});
