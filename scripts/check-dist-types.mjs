/*
 * Checks the built declarations the way a consumer reads them:
 *
 *   pnpm build && pnpm check:dist-types
 *
 * 1. Every `.d.ts` a package ships (its `dist`, and the files its `exports`
 *    name for `types`) must import and re-export its own files with an
 *    extension. TypeScript on `moduleResolution: "NodeNext"` (or `"Node16"`)
 *    resolves `export * from './score/layout'` to nothing, so every name that
 *    comes through it is missing for that consumer, while bundler resolution
 *    finds it. A specifier ending in `.js` must also name a declaration that
 *    exists, so `./score.js` for a folder does not pass.
 * 2. A consumer on `module` and `moduleResolution: "NodeNext"`, in
 *    `scripts/nodenext-consumer`, imports names from every public entry point
 *    through the packages' `exports`, and is type-checked against `dist`.
 *
 * Run it after `pnpm build`: it reads the built files and builds nothing.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packagesDir = join(root, 'packages');
const consumerDir = join(root, 'scripts/nodenext-consumer');

/** Extensions a relative specifier in a declaration may end with. */
const EXTENSIONS = ['.js', '.mjs', '.cjs', '.json', '.css'];

const packages = readdirSync(packagesDir)
  .map((dir) => join(packagesDir, dir))
  .filter((dir) => existsSync(join(dir, 'package.json')))
  .map((dir) => ({ dir, manifest: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) }));

const problems = [];
let scanned = 0;

for (const { dir, manifest } of packages) {
  const files = new Set();
  for (const types of exportedTypes(manifest.exports)) {
    const file = join(dir, types);
    if (!existsSync(file)) {
      problems.push(`${relative(root, file)}: missing; run \`pnpm build\` first`);
      continue;
    }
    files.add(file);
  }
  if (existsSync(join(dir, 'dist'))) {
    for (const file of walk(join(dir, 'dist'))) {
      if (file.endsWith('.d.ts')) files.add(file);
    }
  }
  for (const file of files) {
    scanned++;
    const code = stripComments(readFileSync(file, 'utf8'));
    for (const { specifier, line } of relativeSpecifiers(code)) {
      const where = `${relative(root, file)}:${line}`;
      if (!EXTENSIONS.some((extension) => specifier.endsWith(extension))) {
        problems.push(`${where}: '${specifier}' has no extension`);
      } else if (/\.[mc]?js$/.test(specifier)) {
        const target = resolve(dirname(file), specifier).replace(/\.([mc]?)js$/, '.d.$1ts');
        if (!existsSync(target)) {
          problems.push(`${where}: '${specifier}' names no declaration file`);
        }
      }
    }
  }
}

console.log(`Scanned ${scanned} declaration files in ${packages.length} packages.`);
if (problems.length > 0) {
  console.error(`\n${problems.length} relative specifiers a NodeNext consumer cannot resolve:\n`);
  for (const problem of problems) console.error(`  ${problem}`);
}

const consumerPassed = typeCheckConsumer();

if (problems.length > 0 || !consumerPassed) process.exit(1);
console.log('\nThe declarations resolve under NodeNext.');

/** The `types` files an `exports` map names, at any depth of conditions. */
function exportedTypes(exports) {
  const found = [];
  const visit = (value, key) => {
    if (typeof value === 'string') {
      if (key === 'types') found.push(value);
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) visit(v, k);
    }
  };
  visit(exports, null);
  return found;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

/**
 * Blanks out comments, keeping strings and line breaks, so an example in a
 * doc comment is not read as an import and line numbers stay right.
 */
function stripComments(code) {
  let out = '';
  let i = 0;
  while (i < code.length) {
    const char = code[i];
    const next = code[i + 1];
    if (char === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') i++;
    } else if (char === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? code.length : end + 2;
      out += code.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else if (char === "'" || char === '"' || char === '`') {
      let j = i + 1;
      while (j < code.length && code[j] !== char) j += code[j] === '\\' ? 2 : 1;
      out += code.slice(i, j + 1);
      i = j + 1;
    } else {
      out += char;
      i++;
    }
  }
  return out;
}

/**
 * The relative specifiers of `import … from`, `export … from`, a bare
 * `import '…'` and an `import('…')` type query.
 */
function* relativeSpecifiers(code) {
  const patterns = [
    /\b(?:import|export)\b[^;'"`]*?\bfrom\s*(['"])(\.{1,2}(?:\/[^'"]*)?)\1/g,
    /\bimport\s*(['"])(\.{1,2}(?:\/[^'"]*)?)\1/g,
    /\bimport\s*\(\s*(['"])(\.{1,2}(?:\/[^'"]*)?)\1\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of code.matchAll(pattern)) {
      const line = code.slice(0, match.index + match[0].length).split('\n').length;
      yield { specifier: match[2], line };
    }
  }
}

/**
 * Links every package into the consumer's `node_modules`, as an install
 * would, and type-checks it with the workspace's TypeScript.
 */
function typeCheckConsumer() {
  const scope = join(consumerDir, 'node_modules/@eventuras');
  rmSync(join(consumerDir, 'node_modules'), { recursive: true, force: true });
  mkdirSync(scope, { recursive: true });
  for (const { dir, manifest } of packages) {
    symlinkSync(dir, join(consumerDir, 'node_modules', manifest.name), 'dir');
  }
  const require = createRequire(join(root, 'package.json'));
  const tsc = join(dirname(require.resolve('typescript/package.json')), 'bin/tsc');
  console.log(
    `\nType-checking ${relative(root, consumerDir)} (module and moduleResolution NodeNext):`
  );
  const result = spawnSync(process.execPath, [tsc, '-p', consumerDir, '--pretty', 'false'], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    console.error('\nThe NodeNext consumer does not type-check against the built packages.');
    return false;
  }
  console.log('  passed');
  return true;
}
