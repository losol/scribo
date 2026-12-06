/*
 * Browser checks of the demo: notation blocks in an editor and ScoreView
 * alone, in Chromium through Playwright, at a desktop's width and a phone's.
 * A local script, not part of CI.
 *
 *   pnpm --filter @eventuras/scribo-notation build:site
 *   pnpm --filter @eventuras/scribo-notation e2e
 *
 * It serves the built demo itself. Set BASE to check a server that is already
 * running, such as `pnpm dev`, and SHOTS to a folder to keep screenshots in.
 * Playwright is not a dependency of the package: it is taken from wherever
 * Node finds it (set NODE_PATH if need be).
 */
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');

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

const PORT = 4181;
let failed = 0;
let passed = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`);
  if (ok) passed++;
  else failed++;
}

/** Serves the built demo, and resolves when it answers. */
async function serve() {
  const root = join(__dirname, '..');
  const server = spawn(
    process.execPath,
    [
      join(root, 'node_modules/vite/bin/vite.js'),
      'preview',
      '--config',
      'vite.config.site.ts',
      '--port',
      String(PORT),
      '--strictPort',
      '--host',
      '127.0.0.1',
    ],
    { cwd: root, stdio: 'ignore' }
  );
  const base = `http://127.0.0.1:${PORT}`;
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(base);
      if (response.ok) return { base, stop: () => server.kill() };
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  server.kill();
  throw new Error('The demo did not start. Run `pnpm build:site` first.');
}

const SIZES = [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
];

(async () => {
  const { chromium } = loadPlaywright();
  const served = process.env.BASE ? { base: process.env.BASE, stop: () => {} } : await serve();
  const shots = process.env.SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const size of SIZES) {
      const { name, ...options } = size;
      console.log(`\n${name} ${size.viewport.width}×${size.viewport.height}`);
      const context = await browser.newContext({ ...options, deviceScaleFactor: 2 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      const shoot = async (what) => {
        if (shots)
          await page.screenshot({ path: join(shots, `${name}-${what}.png`), fullPage: true });
      };
      const sideways = () =>
        page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      const markdown = () => page.locator('[data-testid="markdown"]').textContent();

      await page.goto(served.base);
      await page.waitForSelector('.demo-editor .scribo-notation svg[role="img"]');
      const pictures = page.locator('.demo-editor .scribo-notation svg[role="img"]');
      check('every block that reads is drawn as a score', (await pictures.count()) === 4);
      check(
        'a melody is named by its time signature and bars',
        (await page.getByRole('img', { name: 'Melody in 3/4, 4 bars' }).count()) === 1
      );
      check(
        'the staff has clefs, the bass line its F clef',
        (await page.locator('[data-clef="treble"]').count()) > 0 &&
          (await page.locator('[data-clef="bass"]').count()) > 0
      );
      const broken = page.locator('.scribo-notation[data-state="error"]');
      check(
        'a block with a mistake shows its source and the mistake',
        (await broken.locator('.scribo-notation-source').textContent()) ===
          '4/4 | q q h | q q q | w' &&
          (await broken.locator('.scribo-notation-error').textContent()).includes('bar 2')
      );
      check('nothing scrolls sideways', !(await sideways()));
      await shoot('page');

      // A click opens the source; what is typed is drawn; leaving draws it again.
      const rhythm = page.locator('.demo-editor .scribo-notation').first();
      await rhythm.locator('.scribo-notation-picture').click();
      const field = page.getByRole('textbox', { name: 'Notation source' });
      check(
        'a click opens the source, focused',
        await field.evaluate((el) => el === document.activeElement)
      );
      await field.fill('3/4 | q q q | h. | e e e e q');
      check(
        'what is typed is drawn above the field',
        (await rhythm.getByRole('img', { name: 'Rhythm in 3/4, 3 bars' }).count()) === 1
      );
      await field.press('Enter');
      await field.type('| h q');
      check(
        'Enter in the field is a new line, not a new paragraph',
        (await field.inputValue()).includes('\n| h q')
      );
      check('nothing scrolls sideways while editing', !(await sideways()));
      await shoot('editing');
      await page.locator('.demo-bar h1').click();
      check('leaving the field closes it', (await field.count()) === 0);
      check(
        'and draws the new source',
        (await rhythm.getByRole('img', { name: 'Rhythm in 3/4, 4 bars' }).count()) === 1
      );
      check(
        'the Markdown has the new source, as typed',
        (await markdown()).includes('```notation\n3/4 | q q q | h. | e e e e q\n| h q\n```')
      );

      // The keyboard: select the block with the arrow keys, Enter opens, Escape closes.
      await page.locator('.demo-editor h2').first().click();
      // Lexical takes the selection from the DOM once the click has settled.
      await page.waitForTimeout(150);
      await page.keyboard.press('End');
      await page.keyboard.press('ArrowDown');
      const selected = page.locator('.demo-editor .scribo-notation[data-selected]');
      const shows = (locator) =>
        locator
          .first()
          .waitFor({ timeout: 2000 })
          .then(() => true)
          .catch(() => false);
      check('the arrow key selects the block below', await shows(selected));
      await page.keyboard.press('Enter');
      check(
        'Enter on the selected block opens its source',
        await page
          .getByRole('textbox', { name: 'Notation source' })
          .evaluate((el) => el === document.activeElement)
      );
      await page.keyboard.press('Escape');
      check(
        'Escape closes it and leaves the block selected',
        (await page.getByRole('textbox', { name: 'Notation source' }).count()) === 0 &&
          (await selected.count()) === 1
      );
      await page.keyboard.press('Enter');
      check(
        'and Enter opens it again',
        (await page.getByRole('textbox', { name: 'Notation source' }).count()) === 1
      );
      await page.keyboard.press('Escape');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.type('Typed after the block.');
      check(
        'the arrow key leaves the block for the text after it',
        (await markdown()).includes('Typed after the block.') && (await selected.count()) === 0
      );

      // Tab reaches a block's Edit button.
      await page.locator('.demo-editor h1').click();
      await page.waitForTimeout(150);
      let reached = false;
      for (let step = 0; step < 4 && !reached; step++) {
        await page.keyboard.press('Tab');
        reached = await page.evaluate(
          () => document.activeElement?.classList.contains('scribo-notation-edit') ?? false
        );
      }
      check('Tab reaches the Edit button of a block', reached);
      if (reached) {
        await page.keyboard.press('Enter');
        check(
          'Enter on the Edit button opens the source, and adds no paragraph',
          (await page.getByRole('textbox', { name: 'Notation source' }).count()) === 1
        );
        await page.keyboard.press('Escape');
      }

      // Fixing the block with a mistake.
      await broken.locator('.scribo-notation-picture').click();
      await page.getByRole('textbox', { name: 'Notation source' }).fill('4/4 | q q h | q q h | w');
      await page.keyboard.press('Escape');
      check(
        'a mistake put right is drawn',
        (await page.locator('.demo-editor .scribo-notation[data-state="error"]').count()) === 0 &&
          (await pictures.count()) === 5
      );

      // The toolbar inserts a block and opens it.
      await page.locator('.demo-editor h1').click();
      await page.waitForTimeout(150);
      await page.getByRole('button', { name: 'Notation' }).click();
      const inserted = page.getByRole('textbox', { name: 'Notation source' });
      check(
        'the toolbar inserts a block and opens its source',
        (await inserted.inputValue()) === '4/4 | q q q q' &&
          (await inserted.evaluate((el) => el === document.activeElement))
      );
      await page.keyboard.press('Escape');

      // Read-only: no way in, and the scores are still there.
      await page.getByLabel('Read-only').check();
      check(
        'a read-only editor has no Edit buttons',
        (await page.locator('.scribo-notation-edit').count()) === 0 &&
          (await pictures.count()) === 6
      );
      await page.getByLabel('Read-only').uncheck();

      // ScoreView alone: its marks are told to a screen reader in the picture's description.
      const described = await page
        .locator('.demo-drill svg[role="img"]')
        .evaluate(
          (svg) =>
            document.getElementById(svg.getAttribute('aria-describedby') ?? '')?.textContent ?? ''
        );
      check(
        'the marks of a score alone are its description',
        described.includes('Bar 1, note 1: On the beat.') &&
          described.includes('Bar 1, note 3: Not played.')
      );

      // ScoreView alone, with its playhead.
      await page.getByRole('button', { name: 'Play the playhead' }).click();
      await page.waitForTimeout(600);
      check(
        'the playhead is drawn while it plays',
        (await page.locator('[data-testid="playhead"][visibility="visible"]').count()) === 1
      );
      check('nothing scrolls sideways at the end', !(await sideways()));
      await shoot('end');
      check('no console errors', errors.length === 0, errors.join(' | '));
      await context.close();
    }
  } finally {
    await browser.close();
    served.stop();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();
