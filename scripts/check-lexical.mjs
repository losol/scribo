/*
 * Checks how the packages ask for Lexical:
 *
 *   pnpm check:lexical
 *
 * Every `@lexical/*` package depends on `lexical` at exactly its own version,
 * and an editor works only when all of Lexical in it is one copy. So the
 * building blocks do not bring Lexical: they ask the app for it, as peer
 * dependencies in one range, and the app installs one version of everything.
 * `@eventuras/scribo-markdown`, the ready-made editor, takes the app's side:
 * it depends on one exact version of every Lexical package its blocks ask for.
 *
 * The range and the version the workspace develops and tests against are the
 * core's: `peerDependencies.lexical` and `devDependencies.lexical` of
 * `@eventuras/scribo-core`. This checks that
 *
 * 1. the range reads `>=x.y.z <x.y.z`, and the development version is in it;
 * 2. a building block has no Lexical in `dependencies`, asks for every Lexical
 *    package in the core's range, and develops against the core's version;
 * 3. a building block also asks for every Lexical package that a workspace
 *    package it depends on asks for (optional ones aside), so the manifest an
 *    app reads names all of them;
 * 4. the editor asks for no Lexical, and depends on exactly the development
 *    version of every Lexical package its workspace dependencies ask for;
 * 5. every Lexical package the shipped source imports is in `dependencies`
 *    or `peerDependencies`.
 *
 * When dependabot moves the development version past the range, (1) fails
 * until the range is widened: on purpose, once the packages pass on it.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  CORE,
  coreLexical,
  EDITOR,
  inRange,
  isLexical,
  lexicalOf,
  parseRange,
  readPackages,
  root,
} from './lexical.mjs';

const packages = readPackages();
const byName = new Map(packages.map((pkg) => [pkg.manifest.name, pkg]));
const { range, version } = coreLexical(packages);
const problems = [];

if (!parseRange(range)) {
  problems.push(`${CORE}: peerDependencies.lexical is '${range}', not '>=x.y.z <x.y.z'`);
} else if (!inRange(version, range)) {
  problems.push(
    `${CORE}: devDependencies.lexical ${version} is outside the range ${range}. ` +
      'Widen the range in every package once the packages pass on the new version.'
  );
}

/** The Lexical packages a workspace package asks for and may not do without. */
function requiredPeers(manifest) {
  return lexicalOf(manifest.peerDependencies)
    .map(([name]) => name)
    .filter((name) => !manifest.peerDependenciesMeta?.[name]?.optional);
}

/** The Lexical packages the workspace packages this one depends on ask for. */
function inheritedPeers(manifest) {
  const names = new Set();
  for (const dependency of Object.keys(manifest.dependencies ?? {})) {
    const pkg = byName.get(dependency);
    if (pkg) for (const name of requiredPeers(pkg.manifest)) names.add(name);
  }
  return [...names];
}

function shippedSource(dir) {
  const walk = (path) =>
    readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
      const full = join(path, entry.name);
      if (entry.isDirectory()) {
        return ['testing', 'demo', 'node_modules'].includes(entry.name) ? [] : walk(full);
      }
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
    });
  // The deprecated `@eventuras/scribo` has no source, only re-exports.
  return existsSync(join(dir, 'src')) ? walk(join(dir, 'src')) : [];
}

/** The Lexical packages a file imports, by package name. */
function lexicalImports(file) {
  const code = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const names = new Set();
  for (const match of code.matchAll(
    /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"\n]+)['"]/g
  )) {
    const specifier = match[1] ?? '';
    const name = specifier.startsWith('@')
      ? specifier.split('/').slice(0, 2).join('/')
      : specifier.split('/')[0];
    if (isLexical(name)) names.add(name);
  }
  return names;
}

for (const { dir, manifest } of packages) {
  const name = manifest.name;
  const dependencies = lexicalOf(manifest.dependencies);
  const peers = lexicalOf(manifest.peerDependencies);
  const devDependencies = lexicalOf(manifest.devDependencies);
  const inherited = inheritedPeers(manifest);
  const declared = new Set([...dependencies, ...peers].map(([dependency]) => dependency));

  if (name === EDITOR) {
    for (const [peer] of peers) {
      problems.push(`${name}: asks for ${peer}; the editor depends on it`);
    }
    for (const [dependency, pinned] of [...dependencies, ...devDependencies]) {
      if (pinned !== version) problems.push(`${name}: ${dependency} is ${pinned}, not ${version}`);
    }
    for (const needed of inherited) {
      if (!declared.has(needed)) problems.push(`${name}: does not depend on ${needed}`);
    }
  } else {
    for (const [dependency] of dependencies) {
      problems.push(`${name}: ${dependency} is in dependencies; ask for it in peerDependencies`);
    }
    for (const [peer, asked] of peers) {
      if (asked !== range) problems.push(`${name}: asks for ${peer} ${asked}, not ${range}`);
      if (!manifest.devDependencies?.[peer]) {
        problems.push(`${name}: asks for ${peer} but does not develop against it`);
      }
    }
    for (const [dependency, pinned] of devDependencies) {
      if (pinned !== version) {
        problems.push(`${name}: devDependencies ${dependency} is ${pinned}, not ${version}`);
      }
    }
    for (const needed of inherited) {
      if (!declared.has(needed)) {
        problems.push(
          `${name}: does not ask for ${needed}, which a package it depends on asks for`
        );
      }
    }
  }

  for (const file of shippedSource(dir)) {
    for (const imported of lexicalImports(file)) {
      if (!declared.has(imported)) {
        problems.push(`${relative(root, file)}: imports ${imported}, which ${name} does not name`);
      }
    }
  }
}

if (problems.length) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  process.exit(1);
}
console.log(
  `Lexical: the packages ask for ${range} and are developed on ${version} ` +
    `(${packages.length} packages checked).`
);
