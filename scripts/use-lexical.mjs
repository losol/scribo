/*
 * Sets the Lexical version the workspace develops and tests against:
 *
 *   node scripts/use-lexical.mjs floor     the lowest version the range accepts
 *   node scripts/use-lexical.mjs 0.53.0    any version in the range
 *
 * and then `pnpm install --no-frozen-lockfile`. It rewrites every Lexical
 * package in `dependencies` and `devDependencies`, and leaves the peer ranges
 * as they are. CI builds and tests the building blocks on the floor this way,
 * so the low end of the range is tested and not only claimed.
 *
 * The result is for a test run: do not commit it. To move the development
 * version for good, let dependabot bump it, or edit the manifests.
 */
import { writeFileSync } from 'node:fs';
import { coreLexical, inRange, isLexical, parseRange, readPackages } from './lexical.mjs';

const packages = readPackages();
const { range, version: current } = coreLexical(packages);
const argument = process.argv[2];
const version = argument === 'floor' ? parseRange(range)?.floor : argument;

if (!version || !inRange(version, range)) {
  console.error(
    `Usage: node scripts/use-lexical.mjs <floor | version>, with a version in ${range}` +
      (argument ? ` ('${argument}' is not)` : '')
  );
  process.exit(1);
}

for (const { file, text, manifest } of packages) {
  let next = text;
  for (const field of ['dependencies', 'devDependencies']) {
    for (const [name, pinned] of Object.entries(manifest[field] ?? {})) {
      if (!isLexical(name) || pinned === version) continue;
      // Edits the text, so the manifest keeps its layout.
      const entry = new RegExp(
        `("${name.replace(/[/.]/g, '\\$&')}":\\s*)"${pinned.replace(/\./g, '\\.')}"`,
        'g'
      );
      next = next.replace(entry, `$1"${version}"`);
    }
  }
  if (next !== text) writeFileSync(file, next);
}

console.log(`Lexical ${current} → ${version}. Now run: pnpm install --no-frozen-lockfile`);
