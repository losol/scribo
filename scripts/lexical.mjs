/*
 * What the two Lexical scripts share: the packages, and how they ask for
 * Lexical. See `check-lexical.mjs` for the rules.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The package whose manifest holds the range and the development version. */
export const CORE = '@eventuras/scribo-core';

/** The ready-made editor: it depends on one exact version and asks for none. */
export const EDITOR = '@eventuras/scribo-markdown';

export const isLexical = (name) => name === 'lexical' || name.startsWith('@lexical/');

/** The Lexical entries of a dependency field, as `[name, range]`. */
export const lexicalOf = (field = {}) => Object.entries(field).filter(([name]) => isLexical(name));

export function readPackages() {
  const dir = join(root, 'packages');
  return readdirSync(dir)
    .map((name) => join(dir, name))
    .filter((path) => existsSync(join(path, 'package.json')))
    .map((path) => {
      const file = join(path, 'package.json');
      const text = readFileSync(file, 'utf8');
      return { dir: path, file, text, manifest: JSON.parse(text) };
    });
}

/** `>=0.50.0 <0.55.0` as its two ends, or null for any other form. */
export function parseRange(range) {
  const match = /^>=(\d+\.\d+\.\d+) <(\d+\.\d+\.\d+)$/.exec(range ?? '');
  return match ? { floor: match[1], ceiling: match[2] } : null;
}

function compare(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** Whether an exact version is in a range of the form `parseRange` reads. */
export function inRange(version, range) {
  const ends = parseRange(range);
  if (!ends || !/^\d+\.\d+\.\d+$/.test(version ?? '')) return false;
  return compare(version, ends.floor) >= 0 && compare(version, ends.ceiling) < 0;
}

/** The range and the development version, from the core's manifest. */
export function coreLexical(packages) {
  const core = packages.find((pkg) => pkg.manifest.name === CORE);
  if (!core) throw new Error(`${CORE} not found in packages/`);
  return {
    range: core.manifest.peerDependencies?.lexical,
    version: core.manifest.devDependencies?.lexical,
  };
}
