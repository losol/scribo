/*
 * Takes the screenshots in docs/images from the packages' demo sites, in
 * Chromium through Playwright:
 *
 *   pnpm docs:screenshots
 *
 * It builds the demos to a temporary folder and serves them itself. Playwright
 * is not a dependency of this repository: it is taken from wherever Node
 * finds it (set NODE_PATH if need be), as in packages/scribo-chords/scripts/e2e.cjs.
 * The demos show only content from this repository: the README in the
 * Markdown editor, the made-up sample song in the chords demo, and the
 * made-up music in the notation demo.
 */
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { buildDemos, root } from './docs-demos.mjs';

const require = createRequire(import.meta.url);

function loadPlaywright() {
  for (const candidate of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try {
      return require(candidate);
    } catch {
      // Try the next one.
    }
  }
  throw new Error('Playwright not found. Set NODE_PATH to a folder that has it.');
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

/** Serves a folder of static files on a free port. */
async function serve(dir) {
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
    const file = join(dir, path.endsWith('/') ? `${path}index.html` : path);
    try {
      const body = readFileSync(file);
      response.writeHead(200, {
        'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { base: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() };
}

const images = join(root, 'docs/images');
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true };

/** A screenshot of one element, or of the top `height` pixels of it. */
async function shoot(page, selector, name, height) {
  const box = await page.locator(selector).first().boundingBox();
  const path = join(images, name);
  await page.screenshot({
    path,
    clip: { ...box, height: height ? Math.min(height, box.height) : box.height },
  });
  console.log(`${name}  ${Math.round(statSync(path).size / 1024)} kB`);
}

const site = mkdtempSync(join(tmpdir(), 'scribo-docs-'));
buildDemos(site);
const served = await serve(site);
const browser = await loadPlaywright().chromium.launch();
try {
  const desktop = await browser.newContext(DESKTOP);
  const page = await desktop.newPage();

  // The Markdown editor, holding the start of the README.
  await page.goto(`${served.base}/demo/markdown/`);
  await page.waitForSelector('.markdown-editor [contenteditable=true]');
  await shoot(page, '.editor-container', 'markdown-editor.png', 600);

  // The song editor on the core, with the sample song.
  await page.goto(`${served.base}/demo/chords/`);
  await page.waitForSelector('.demo-editor .scribo-chords-line');
  await shoot(page, '.demo-sheet', 'chords-editor.png', 640);

  // The same song in the reader, two semitones up.
  await page.getByRole('tab', { name: 'Read' }).click();
  await page.getByRole('button', { name: 'Transpose up', exact: true }).click();
  await page.getByRole('button', { name: 'Transpose up', exact: true }).click();
  await shoot(page, '.demo-sheet', 'chords-reader.png', 640);

  // Notation blocks in an editor: the rhythm line and the melody on the staff,
  // which reach further down than a desktop's window.
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto(`${served.base}/demo/notation/`);
  await page.waitForSelector('.demo-editor .scribo-notation svg[role="img"]');
  await shoot(page, '.demo-sheet', 'notation-editor.png', 790);

  // Play mode, at the width of a phone. The phone is put in the middle of a
  // picture as wide as the others, so a page shows it at the size of a phone
  // and not across the whole column.
  const phone = await browser.newContext(PHONE);
  const play = await phone.newPage();
  await play.goto(`${served.base}/demo/chords/?play`);
  await play.waitForSelector('.scribo-chords-play-scroll');
  const shot = (await play.screenshot()).toString('base64');
  // As tall as the phone, so the clip below takes the whole of it.
  await page.setViewportSize({ width: 1280, height: PHONE.viewport.height });
  await page.setContent(
    `<body style="margin:0;display:flex;justify-content:center">
      <img id="phone" width="${PHONE.viewport.width}" style="border-radius:20px"
        src="data:image/png;base64,${shot}">
    </body>`
  );
  await page.locator('#phone').evaluate((image) => image.decode());
  const path = join(images, 'chords-play.png');
  await page.screenshot({
    path,
    omitBackground: true,
    clip: { x: (1280 - 848) / 2, y: 0, width: 848, height: PHONE.viewport.height },
  });
  console.log(`chords-play.png  ${Math.round(statSync(path).size / 1024)} kB`);
} finally {
  await browser.close();
  served.stop();
  rmSync(site, { recursive: true, force: true });
}
