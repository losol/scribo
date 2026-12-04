/*
 * Builds the docs site into ./dist:
 *
 *   pnpm docs:build
 *
 * 1. `lectio build` collects the Markdown named in docs.config.ts and
 *    prerenders the site. It empties ./dist first, so everything else is
 *    added after it.
 * 2. The images the pages show are copied in. lectio 0.3.0 collects Markdown
 *    only; this step goes away once lectio collects images itself.
 * 3. The demos of the packages are built under /demo/.
 * 4. 404.html, which static hosts such as Cloudflare Pages serve for unknown
 *    paths, is a copy of lectio's fallback page.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { buildDemos, root, run } from './docs-demos.mjs';

const dist = join(root, 'dist');

run(process.execPath, [join(root, 'node_modules/lectio-docs/bin/lectio.mjs'), 'build']);

copyImages();
buildDemos(dist);
copyFileSync(join(dist, '__spa-fallback.html'), join(dist, '404.html'));
console.log(`\nDocs site with images and demos → ${dist}`);

/**
 * Copies every image a page refers to with a relative path to where a browser
 * will ask for it. A page is prerendered to `<slug>/index.html`, and the `src`
 * is left as written, so the address depends on how the page was reached:
 * `../images/x.png` in `/guides/page` is `/images/x.png`, but with a trailing
 * slash, which is what most static hosts redirect to, it is
 * `/guides/images/x.png`. The image is copied to both.
 */
function copyImages() {
  const { pages } = JSON.parse(readFileSync(join(root, '.lectio/manifest.json'), 'utf-8'));
  const copied = new Set();
  for (const page of pages) {
    const markdown = readFileSync(join(root, page.source), 'utf-8');
    for (const [, src] of markdown.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g)) {
      if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(src)) continue;
      const file = join(root, dirname(page.source), decodeURIComponent(src));
      if (!existsSync(file)) {
        console.error(`${page.source}: the image ${src} does not exist`);
        process.exit(1);
      }
      for (const base of new Set([page.slug, `${page.slug.replace(/\/$/, '')}/`])) {
        const target = join(dist, posix.resolve(posix.dirname(`${base}x`), src));
        if (copied.has(target)) continue;
        copied.add(target);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(file, target);
      }
    }
  }
  console.log(`Copied images to ${copied.size} places in dist`);
}
