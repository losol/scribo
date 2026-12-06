// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as root from './index.js';
import * as score from './score/index.js';
import * as song from './song/index.js';

const PACKAGE = resolve(import.meta.dirname, '..');
const SRC = join(PACKAGE, 'src');

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"\n]+)\1/g;

/** The code of a file, without its comments: they may show imports as examples. */
const codeOf = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const specifiersOf = (file: string) =>
  [...codeOf(file).matchAll(SPECIFIER)].map((match) => match[2] ?? '');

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

/** The package's own files an entry reaches, and the modules outside it that they name. */
function reachOf(entry: string, suffixes: string[]) {
  const seen = new Set<string>();
  const externals = new Set<string>();
  const queue = [resolve(PACKAGE, entry)];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const specifier of specifiersOf(file)) {
      if (specifier.startsWith('.')) queue.push(fileOf(file, specifier, suffixes));
      else externals.add(specifier);
    }
  }
  return {
    files: [...seen].map((file) => file.slice(PACKAGE.length + 1)),
    externals: [...externals],
  };
}

/** Every module the package ships: all of `src` but the tests. */
function shipped(directory = SRC): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return shipped(path);
    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
  });
}

const SOURCE = ['.ts'];
const DECLARATIONS = ['.d.ts'];
const named = (files: string[]) => files.map((file) => [file.slice(PACKAGE.length + 1), file]);

describe('a package that needs nothing', () => {
  it('ships modules of the score and of the song model', () => {
    const files = shipped().map((file) => file.slice(SRC.length + 1));
    expect(files.filter((file) => file.startsWith('score/')).length).toBeGreaterThan(5);
    expect(files.filter((file) => file.startsWith('song/')).length).toBeGreaterThan(5);
  });

  it.each(named(shipped()))('%s imports only files of the package', (_name, file) => {
    for (const specifier of specifiersOf(file)) {
      expect(specifier, `${specifier} is not a file of the package`).toMatch(
        /^\.\.?\/[\w-]+(\/[\w-]+)?\.js$/
      );
      // And never out of `src`.
      expect(resolve(dirname(file), specifier).startsWith(SRC)).toBe(true);
    }
  });

  it.each(named(shipped()))('%s uses nothing of a browser or of Node', (_name, file) => {
    expect(codeOf(file)).not.toMatch(/\b(document|window|navigator|process|require)\b\s*[.(]/);
  });

  it.each(['src/index.ts', 'src/score/index.ts', 'src/song/index.ts'])(
    '%s reaches no module outside the package',
    (entry) => {
      expect(reachOf(entry, SOURCE).externals).toEqual([]);
    }
  );

  it('has no dependencies of any kind for an app to install', () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf8'));
    expect(manifest.dependencies).toBeUndefined();
    expect(manifest.peerDependencies).toBeUndefined();
    expect(manifest.optionalDependencies).toBeUndefined();
  });

  // The declarations a consumer gets. Build first, then set the variable.
  it
    .runIf(process.env.SCRIBO_TEST_BUILT_PACKAGES)
    .each(['dist/index.d.ts', 'dist/score/index.d.ts', 'dist/song/index.d.ts'])(
    '%s names no module outside the package',
    (entry) => {
      expect(reachOf(entry, DECLARATIONS).externals).toEqual([]);
    }
  );
});

describe('the entries', () => {
  it('has the three entries, and ships only what is built', () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf8'));
    expect(Object.keys(manifest.exports)).toEqual(['.', './score', './song']);
    expect(manifest.files).toEqual(['dist', 'README.md', 'LICENSE.md', 'CHANGELOG.md']);
    expect(manifest.sideEffects).toBe(false);
  });

  it('keeps the song model out of the score entry, and the score out of the song entry', () => {
    const scoreFiles = reachOf('src/score/index.ts', SOURCE).files;
    const songFiles = reachOf('src/song/index.ts', SOURCE).files;
    expect(scoreFiles.filter((file) => file.startsWith('src/song/'))).toEqual([]);
    expect(songFiles.filter((file) => file.startsWith('src/score/'))).toEqual([]);
  });

  it('has everything of both parts in the root entry', () => {
    expect(Object.keys(root).sort()).toEqual(
      [...new Set([...Object.keys(score), ...Object.keys(song)])].sort()
    );
    expect(root.parsePart).toBe(score.parsePart);
    expect(root.parseChordPro).toBe(song.parseChordPro);
  });

  it('has the types of both parts too, with the two parsers’ options named apart', () => {
    // Values are compared above; types are not there at run time, so the names are read.
    const namesIn = (file: string) =>
      new Set(
        [...codeOf(join(SRC, file)).matchAll(/\bexport\s*\{([^}]*)\}/g)].flatMap((match) =>
          (match[1] ?? '')
            .split(',')
            .map((name) => name.replace(/^\s*type\s+/, '').trim())
            .filter(Boolean)
        )
      );
    const rootNames = namesIn('index.ts');
    for (const name of namesIn('song/index.ts')) {
      const wanted = name === 'ParseOptions' ? 'ParseOptions as ChordProParseOptions' : name;
      expect(rootNames.has(wanted), name).toBe(true);
    }
    expect(rootNames.has('ParseOptions as PartParseOptions')).toBe(true);
    expect(codeOf(join(SRC, 'score/index.ts'))).toContain("export * from './text.js'");
  });
});
