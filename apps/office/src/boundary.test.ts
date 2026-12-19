import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The boundary rule: the app is a standalone single-page app that any host can
 * serve. It talks to its host through the page's meta tags and an HTTP API,
 * so nothing in it may import a host's package (civitas was its first home),
 * or reach outside the folder.
 */
const APP = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(APP, 'src');
/** The one file outside the folder that tooling may read: the workspace's source aliases. */
const WORKSPACE_ALIASES = resolve(APP, '..', '..', 'vite.workspace.ts');

function files(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory())
      return entry.name === 'node_modules' || entry.name === 'dist' ? [] : files(path);
    return /\.(?:[cm]?[jt]sx?|css|html)$/.test(entry.name) ? [path] : [];
  });
}

/** Every module specifier in a file: imports, re-exports, dynamic imports, requires, CSS imports. */
function specifiers(source: string): string[] {
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[^"'`;]*?\sfrom\s*)?["']([^"']+)["']/g,
    /\bimport\s*\(\s*["'`]([^"'`]+)["'`]/g,
    /\brequire\s*\(\s*["'`]([^"'`]+)["'`]/g,
    /@import\s+(?:url\(\s*)?["']([^"']+)["']/g,
    /\b(?:src|href)=["']([^"']+)["']/g,
  ];
  const found = patterns.flatMap((pattern) =>
    [...source.matchAll(pattern)].map((match) => match[1] ?? '')
  );
  return [...new Set(found)];
}

function violations(file: string, source: string): string[] {
  return specifiers(source).flatMap((specifier) => {
    const where = `${relative(APP, file)}: ${specifier}`;
    if (specifier === '@civitas' || specifier.startsWith('@civitas/'))
      return [`${where} (a civitas package)`];
    if (specifier.startsWith('.')) {
      const target = resolve(dirname(file), specifier);
      if (file === join(APP, 'vite.config.ts') && target === WORKSPACE_ALIASES) return [];
      if (target !== APP && !target.startsWith(APP + sep)) return [`${where} (outside the app)`];
    }
    if (specifier.startsWith('/') && !file.endsWith('.html'))
      return [`${where} (an absolute path)`];
    return [];
  });
}

describe('the import boundary', () => {
  it('finds the specifiers it should', () => {
    const found = specifiers(`
      import a from "one";
      import type { B } from 'two';
      import "three.css";
      export { c } from "four";
      export * from "five";
      const d = await import("six");
      const e = require('seven');
      import {
        f,
      } from "eight";
    `);
    expect(found.sort()).toEqual([
      'eight',
      'five',
      'four',
      'one',
      'seven',
      'six',
      'three.css',
      'two',
    ]);
    expect(specifiers('@import "nine.css";')).toEqual(['nine.css']);
  });

  it('flags a civitas package and a path that leaves the app', () => {
    const file = join(SRC, 'shell', 'example.ts');
    // Put together here, so this file does not hold the imports it forbids.
    const importing = (specifier: string) => `import { x } from "${specifier}";`;
    expect(violations(file, importing(['@civitas', 'models'].join('/')))).toHaveLength(1);
    expect(violations(file, importing(`${'../'.repeat(3)}web/app/root`))).toHaveLength(1);
    expect(violations(file, importing(`${'../'.repeat(4)}packages/db/src`))).toHaveLength(1);
    expect(violations(file, importing('../store'))).toEqual([]);
    expect(violations(file, importing('../../vite.config'))).toEqual([]);
    expect(violations(file, importing(`${'../'.repeat(4)}vite.workspace.ts`))).toHaveLength(1);
    expect(violations(join(APP, 'vite.config.ts'), importing('../../vite.workspace.ts'))).toEqual(
      []
    );
    expect(violations(file, importing('@eventuras/scribo-core'))).toEqual([]);
  });

  it('holds for every source file, the config files and the scripts', () => {
    const checked = [
      ...files(SRC),
      ...files(join(APP, 'scripts')),
      join(APP, 'vite.config.ts'),
      join(APP, 'index.html'),
    ];
    expect(checked.length).toBeGreaterThan(10);
    expect(checked.flatMap((file) => violations(file, readFileSync(file, 'utf8')))).toEqual([]);
  });

  it('bundles what it depends on: dev dependencies only, with Lexical pinned exactly', () => {
    const manifest = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    // The package ships the built app, so whoever installs it installs nothing else.
    expect(manifest.dependencies).toBeUndefined();
    expect(manifest.peerDependencies).toBeUndefined();
    for (const [name, range] of Object.entries(manifest.devDependencies)) {
      expect(name.startsWith('@civitas/'), name).toBe(false);
      if (name.startsWith('@eventuras/scribo-')) expect(range, name).toBe('workspace:^');
      else expect(range, name).not.toMatch(/^(?:workspace|link|file|catalog):/);
      if (name === 'lexical' || name.startsWith('@lexical/')) expect(range, name).toBe('0.50.0');
    }
  });

  it('extends no config from outside the folder', () => {
    const tsconfig = readFileSync(join(APP, 'tsconfig.json'), 'utf8');
    expect(tsconfig).not.toMatch(/"extends"/);
    const scripts = (
      JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')) as {
        scripts: Record<string, string>;
      }
    ).scripts;
    for (const [name, script] of Object.entries(scripts)) expect(script, name).not.toContain('..');
  });
});
