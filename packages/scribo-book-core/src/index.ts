/**
 * Books made of pages, photo books first, in plain TypeScript: no React, no
 * Lexical, no DOM, so it runs the same in a browser, on a server and in an
 * agent's tool.
 *
 * Each part also has an entry of its own: `./book` (the model, the
 * operations on it and the book as a document), `./templates`, `./grid`,
 * `./layout`, `./validate`, `./suggest` and `./plan`.
 */
export * from './book/index.js';
export * from './grid/index.js';
export * from './layout/index.js';
export * from './plan/index.js';
export * from './suggest/index.js';
export * from './templates/index.js';
export * from './validate/index.js';
