/*
 * Browser checks of Loskontoret in Chromium through Playwright: a note, a
 * song, the views, export and import, ChordPro pasted, copied and
 * downloaded, delete, and the same on a phone's width; then a song shared
 * with the reader, the page a public link opens, and the share dialog's
 * public link as its owner sees it, against an API that the script answers
 * itself. A local script, not part of CI.
 *
 *   pnpm --filter @eventuras/los-office build
 *   pnpm --filter @eventuras/los-office e2e
 *   pnpm --filter @eventuras/los-office shots     # the same, and screenshots
 *
 * It serves the built app itself (`vite preview`). Set BASE to check a server
 * that is already running, such as `pnpm dev`. Screenshots go to SHOTS_DIR
 * (default: shots/ in this folder, which git ignores).
 *
 * Playwright is not a dependency of the app: it is taken from wherever Node
 * finds it (set NODE_PATH if need be). The script never downloads a browser.
 */
const { spawn } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync, mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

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

const ROOT = join(__dirname, '..');
const PORT = 4183;
const SHOTS = process.argv.includes('--shots');
const SHOTS_DIR = process.env.SHOTS_DIR || join(ROOT, 'shots');
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

let failed = 0;
let passed = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  ${extra}` : ''}`);
  if (ok) passed++;
  else failed++;
}

/** Serves the built app, and resolves when it answers. */
async function serve() {
  if (process.env.BASE) return { base: process.env.BASE, stop: () => {} };
  const server = spawn(
    process.execPath,
    [
      join(ROOT, 'node_modules/vite/bin/vite.js'),
      'preview',
      '--port',
      String(PORT),
      '--strictPort',
      '--host',
      '127.0.0.1',
    ],
    { cwd: ROOT, stdio: 'ignore' }
  );
  const base = `http://127.0.0.1:${PORT}/`;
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
  throw new Error('The preview server did not start. Run the build first.');
}

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS_DIR, { recursive: true });
  // Let fonts and the save line settle.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(SHOTS_DIR, `${name}.png`) });
}

const saved = (page) => page.locator('[data-testid="save-status"][data-status="saved"]');
const stored = (page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('loskontoret:doc:'))
      .map((key) => ({
        id: key.slice('loskontoret:doc:'.length),
        ...JSON.parse(localStorage.getItem(key)),
      }))
  );
const noSidewaysScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const chordsOf = (json) =>
  [...json.matchAll(/"type":"chord","version":1,"symbol":"([^"]+)"/g)].map((match) => match[1]);
const isFocused = (locator) => locator.evaluate((element) => element === document.activeElement);
/** Whether focus is on the element, or comes to it soon: a menu moves focus a moment after it opens. */
async function focused(locator, timeout = 2000) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await isFocused(locator).catch(() => false)) return true;
    if (Date.now() > end) return false;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());
const setClipboard = (page, value) =>
  page.evaluate((text) => navigator.clipboard.writeText(text), value);
/** The «Kopiert» toast. */
const copiedToast = (page, word = 'Kopiert') =>
  page.locator('[data-testid="toast-success"]', { hasText: word });
/** Waits until something is on the clipboard, after it was emptied; the write is asynchronous. */
const clipboardFilled = (page) =>
  page.waitForFunction(() => navigator.clipboard.readText().then((text) => text.length > 0));
/** Closes the toasts, so that none is left over for the next check. */
async function closeToasts(page) {
  for (const toast of await page.locator('[data-testid^="toast-"]').all()) {
    await toast.getByRole('button').click();
  }
  await page.locator('[data-testid^="toast-"]').first().waitFor({ state: 'detached' });
}
/** A Ratio UI split button's two parts: the main action, and the arrow that opens its menu. */
const splitMain = (page, testId) => page.getByTestId(testId).locator('button').first();
const splitArrow = (page, testId) => page.getByTestId(testId).locator('button[aria-haspopup]');
/**
 * Opens a menu by its button. The button is scrolled to first, and the
 * scroll let settle: React Aria closes an open menu when the page scrolls, and
 * Playwright's own scroll before a click can land just after the menu opened.
 */
async function openMenu(page, opener) {
  await opener.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  await opener.click();
  await page.getByRole('menu').waitFor();
}
/** Opens a menu and picks an item that downloads; resolves with the download. */
async function downloadFromMenu(page, opener, item) {
  await openMenu(page, opener);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: item }).click(),
  ]);
  return download;
}

/** Everything a visitor does, once per screen size. */
async function scenario(browser, base, viewport, tag) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    acceptDownloads: true,
    locale: 'nb-NO',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const t = (name) => `${tag}: ${name}`;
  const phone = tag === 'phone';

  await page.goto(base);
  check(t('the list opens in Bokmål'), (await page.locator('h1').innerText()) === 'Loskontoret');
  check(
    t('it says «Bare du ser dette»'),
    (await page.getByTestId('only-you').innerText()).includes('Bare du ser dette')
  );
  check(
    t('and where it is kept: in this browser, with no host to keep it'),
    (await page.getByTestId('kept-where').innerText()).includes('lagret i denne nettleseren') &&
      (await page.getByTestId('host-home').count()) === 0
  );
  check(
    t('it says the documents live in this browser only'),
    (await page.getByTestId('local-only').innerText()).includes('bare i denne nettleseren')
  );
  check(
    t('both shelves start empty'),
    (await page.getByText('Ingen notater ennå').count()) === 1 &&
      (await page.getByText('Ingen sanger ennå').count()) === 1
  );
  check(
    t('with nothing shared, there is no «Delt med meg»'),
    (await page.getByText('Delt med meg').count()) === 0
  );
  check(t('the empty list fits the screen'), await noSidewaysScroll(page));

  // ---- a record the app cannot read is still in the export
  const newer = {
    schema: 2,
    kind: 'note',
    title: 'Fra framtida',
    pages: [],
    revision: 7,
    updatedAt: 'x',
  };
  await page.evaluate(
    (record) => localStorage.setItem('loskontoret:doc:newer', JSON.stringify(record)),
    newer
  );
  await page.reload();
  await page.getByText('Ingen notater ennå').waitFor();
  check(
    t('«Last ned alt» is there when the only records are ones the app cannot read'),
    await page.getByTestId('download-all').isEnabled()
  );
  const [unreadable] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download-all').click(),
  ]);
  const kept = JSON.parse(readFileSync(await unreadable.path(), 'utf8'));
  check(
    t('and the export holds them as stored'),
    kept.documents.length === 0 &&
      kept.unreadable.length === 1 &&
      kept.unreadable[0].raw.title === 'Fra framtida'
  );
  await page.evaluate(() => localStorage.removeItem('loskontoret:doc:newer'));
  await page.reload();

  // ---- a note
  await page.getByTestId('new-note').click();
  await page.getByTestId('title').fill('Dugnad på kaia');
  const note = page.locator('.office-note');
  await note.click();
  await page.keyboard.type('Ta med hansker og godt humør.');
  check(
    t(
      "on its own the app offers no sharing, and a document's page leaves the bar's «Bare du ser dette» to the list"
    ),
    (await page.getByTestId('share').count()) === 0 &&
      (await page.getByTestId('only-you').count()) === 0 &&
      (await page.getByTestId('who-sees').count()) === 0
  );
  await page.keyboard.press('Enter');
  await page.keyboard.type('# Hvem tar med hva');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- kaffe fra kafeen');
  await page.keyboard.press('Enter');
  await page.keyboard.type('vafler');
  check(
    t('typing shows «Lagrer …»'),
    (await page.getByTestId('save-status').getAttribute('data-status')) === 'saving'
  );
  await saved(page).waitFor();
  check(t('then «Lagret»'), (await page.getByTestId('save-status').innerText()).includes('Lagret'));
  check(
    t('Markdown typed becomes a heading and a list'),
    (await note.locator('h1').count()) === 1 && (await note.locator('ul li').count()) === 2
  );
  let documents = await stored(page);
  check(
    t('the note is stored in the envelope'),
    documents.length === 1 &&
      documents[0].schema === 1 &&
      documents[0].kind === 'note' &&
      documents[0].title === 'Dugnad på kaia' &&
      documents[0].revision > 1 &&
      Array.isArray(documents[0].body.root.children)
  );
  check(t('the note fits the screen'), await noSidewaysScroll(page));
  if (tag === 'desktop') await shot(page, '02-note');

  await page.reload();
  check(
    t('after a reload the note is there'),
    (await page.locator('.office-note').innerText()).includes('vafler') &&
      (await page.getByTestId('title').inputValue()) === 'Dugnad på kaia'
  );
  const revisionBefore = (await stored(page))[0].revision;
  await page.locator('.office-note').click();
  await page.waitForTimeout(900);
  check(
    t('opening and clicking does not save'),
    (await stored(page))[0].revision === revisionBefore
  );

  // ---- closing the page before the debounce has fired
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' og sjokolade');
  await page.reload();
  await page.locator('.office-note').waitFor();
  check(
    t('what was typed just before a reload is there after it'),
    (await page.locator('.office-note').innerText()).includes('og sjokolade')
  );
  await saved(page).waitFor();
  check(
    t('and it is saved as a document, with no draft left'),
    JSON.stringify((await stored(page))[0].body).includes('og sjokolade') &&
      (await page.evaluate(
        () => Object.keys(localStorage).filter((key) => key.startsWith('loskontoret:draft:')).length
      )) === 0
  );

  // ---- leaving for the list before the debounce has fired
  await page.locator('.office-note').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' og kanel');
  await page.locator('.office-back').click();
  await page.locator('[data-testid="document"]').first().waitFor();
  check(
    t('leaving right after typing saves first'),
    JSON.stringify((await stored(page))[0].body).includes('og kanel')
  );
  await page.locator('[data-testid="document"] a').first().click();
  await page.locator('.office-note').waitFor();

  const [markdown] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download').click(),
  ]);
  const markdownText = readFileSync(await markdown.path(), 'utf8');
  check(
    t('the note downloads as Markdown'),
    markdown.suggestedFilename() === 'Dugnad-pa-kaia.md' &&
      markdownText.startsWith('# Dugnad på kaia\n') &&
      markdownText.includes('- kaffe fra kafeen'),
    markdown.suggestedFilename()
  );

  // ---- a song
  await page.locator('.office-back').click();
  await page.getByTestId('new-song').click();
  await page.getByTestId('title').fill('Kaffe på kaia');
  await page.getByTestId('song-key').fill('Am');
  const song = page.locator('.office-song');
  await song.locator('.scribo-chords-line').first().click();
  await page.keyboard.type('[Am]Kaffen er varm på ka[G]feen');
  await page.keyboard.press('Enter');
  await page.keyboard.type('[C]ferga går snart fra [Em]kaia');
  check(
    t('typing [Am] makes a chord'),
    (await song.locator('.scribo-chords-chord').count()) === 4 &&
      !(await song.innerText()).includes('[Am]')
  );
  await saved(page).waitFor();
  documents = await stored(page);
  const songDocument = documents.find((document) => document.kind === 'song');
  const storedSong = JSON.stringify(songDocument.body);
  check(
    t('the chord is a chord node in the stored JSON'),
    storedSong.includes('"type":"chord"') && storedSong.includes('"type":"song-line"')
  );
  check(t('the song editor fits the screen'), await noSidewaysScroll(page));
  if (tag === 'desktop') await shot(page, '03-song-editor');

  // ---- transpose: a view setting
  const revision = songDocument.revision;
  await page.getByRole('button', { name: 'Transponer opp' }).click();
  await page.getByRole('button', { name: 'Transponer opp' }).click();
  check(
    t('transposed two up, the editor shows Hm'),
    (await song.locator('.scribo-chords-chord').first().innerText()).trim() === 'Hm',
    await song.locator('.scribo-chords-chord').first().innerText()
  );
  check(
    t('the shown key follows'),
    (await page.getByTestId('shown-key').innerText()).includes('Hm')
  );
  await page.getByRole('tab', { name: 'Les' }).click();
  const reader = page.getByTestId('reader');
  const readerChords = (await reader.locator('.scribo-chords-reader-chord').allInnerTexts())
    .map((chord) => chord.trim())
    .filter(Boolean);
  check(
    t('the reader shows the song transposed'),
    readerChords.join(' ') === 'Hm A D F#m',
    readerChords.join(' ')
  );
  check(
    t('the reader has no editor in it'),
    (await reader.locator('[contenteditable]').count()) === 0
  );
  await page.waitForTimeout(900);
  const after = (await stored(page)).find((document) => document.id === songDocument.id);
  check(
    t('transposing changed nothing that is stored'),
    after.revision === revision && JSON.stringify(after.body) === storedSong
  );
  check(t('the reader fits the screen'), await noSidewaysScroll(page));
  if (tag === 'desktop') await shot(page, '04-reader-transposed');

  // ---- play mode
  await page.getByTestId('play').click();
  const play = page.locator('.scribo-chords-play');
  await play.waitFor();
  const playText = await play.innerText();
  check(
    t('play mode shows the song, transposed, under its title'),
    playText.includes('Kaffe på kaia') && playText.includes('Hm') && playText.includes('feen')
  );
  check(
    t('play mode speaks Bokmål'),
    (await play.getByRole('button', { name: 'Tilbake' }).count()) === 1
  );
  check(t('play mode fits the screen'), await noSidewaysScroll(page));
  if (tag === 'phone') await shot(page, '05-play-mode-phone');
  await page.keyboard.press('Escape');
  check(t('Escape leaves play mode'), (await play.count()) === 0);
  await page.getByRole('button', { name: 'Transponer ned' }).click();
  await page.getByRole('button', { name: 'Transponer ned' }).click();
  await page.getByRole('tab', { name: 'Rediger' }).click();

  // ---- ChordPro out, and in again: «Kopier ChordPro», and «Last ned ChordPro» under the arrow
  const arrow = splitArrow(page, 'chordpro');
  check(
    t("the song's page has «Kopier ChordPro», and an arrow with a name"),
    (await splitMain(page, 'chordpro').innerText()).includes('Kopier ChordPro') &&
      (await arrow.getAttribute('aria-label')) === 'Flere ChordPro-valg' &&
      (await page.getByTestId('download').count()) === 0
  );
  await openMenu(page, arrow);
  const songMenu = page.getByRole('menu');
  check(
    t('the arrow holds «Last ned ChordPro»'),
    (await songMenu.getByRole('menuitem').allInnerTexts())
      .map((item) => item.trim())
      .join(' | ') === 'Last ned ChordPro'
  );
  check(t("the song's page with its menu open fits the screen"), await noSidewaysScroll(page));
  await shot(page, phone ? '13-song-chordpro-menu-phone' : '13-song-chordpro-menu');
  await page.keyboard.press('Escape');
  await songMenu.waitFor({ state: 'detached' });

  // On the keyboard: Tab from the main part to the arrow, Enter or ArrowDown opens, Escape gives focus back.
  await splitMain(page, 'chordpro').focus();
  await page.keyboard.press('Tab');
  check(t('Tab goes from «Kopier ChordPro» to its arrow'), await focused(arrow));
  await page.keyboard.press('Enter');
  const downloadItem = page.getByRole('menuitem', { name: 'Last ned ChordPro' });
  await downloadItem.waitFor();
  check(t('Enter on the arrow opens the menu, with its item focused'), await focused(downloadItem));
  await page.keyboard.press('Escape');
  await downloadItem.waitFor({ state: 'detached' });
  check(t('Escape closes it, and focus is back on the arrow'), await focused(arrow));
  await page.keyboard.press('ArrowDown');
  await downloadItem.waitFor();
  const [byKeyboard] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Enter'),
  ]);
  check(
    t('ArrowDown opens it too, and Enter on the item downloads'),
    byKeyboard.suggestedFilename() === 'Kaffe-pa-kaia.cho',
    byKeyboard.suggestedFilename()
  );

  const chordPro = await downloadFromMenu(page, arrow, 'Last ned ChordPro');
  const chordProText = readFileSync(await chordPro.path(), 'utf8');
  check(
    t('the song downloads as ChordPro, as stored'),
    chordPro.suggestedFilename() === 'Kaffe-pa-kaia.cho' &&
      chordProText.includes('{title: Kaffe på kaia}') &&
      chordProText.includes('{key: Am}') &&
      chordProText.includes('[Am]Kaffen er varm på ka[G]feen'),
    chordPro.suggestedFilename()
  );

  await setClipboard(page, '');
  await splitMain(page, 'chordpro').click();
  await copiedToast(page).waitFor();
  await clipboardFilled(page);
  check(
    t('«Kopier ChordPro» puts the song on the clipboard, as it downloads, and says «Kopiert»'),
    (await clipboard(page)) === chordProText
  );
  check(t('the «Kopiert» toast fits the screen'), await noSidewaysScroll(page));
  await shot(page, phone ? '14-copied-phone' : '14-copied');
  await closeToasts(page);

  // ---- the key is stored in English names, as the chords are
  const keyOf = async () =>
    (await stored(page)).find((document) => document.id === songDocument.id).body.root.children[0]
      .meta.key;
  await page.getByTestId('song-key').fill('Hm');
  await page.getByTestId('title').focus();
  await saved(page).waitFor();
  check(t('a key typed as Hm is stored as Bm'), (await keyOf()) === 'Bm', String(await keyOf()));
  check(
    t('and still shown as Hm'),
    (await page.getByTestId('song-key').inputValue()) === 'Hm' &&
      (await page.getByTestId('shown-key').innerText()).includes('Hm')
  );
  const inH = await downloadFromMenu(page, arrow, 'Last ned ChordPro');
  check(
    t('ChordPro gets the key in English names too'),
    readFileSync(await inH.path(), 'utf8').includes('{key: Bm}')
  );
  await page.getByTestId('song-key').fill('X');
  await page.getByTestId('title').focus();
  check(
    t('text that is no key is not stored'),
    (await keyOf()) === 'Bm' && (await page.getByTestId('song-key').inputValue()) === 'Hm'
  );
  await page.getByTestId('song-key').fill('Am');
  await page.getByTestId('title').focus();
  await saved(page).waitFor();

  await page.locator('.office-back').click();
  const file = join(mkdtempSync(join(tmpdir(), 'loskontoret-')), 'import.cho');
  writeFileSync(file, chordProText.replace('Kaffe på kaia', 'Kaffe på kaia, igjen'));
  const songbookIn = page.getByTestId('chordpro-in');
  check(
    t(
      "the song book's head has «Lim inn ChordPro», and an arrow with a name, and no «Importer ChordPro»"
    ),
    (await splitMain(page, 'chordpro-in').innerText()).includes('Lim inn ChordPro') &&
      (await splitArrow(page, 'chordpro-in').getAttribute('aria-label')) ===
        'Flere ChordPro-valg' &&
      (await page.getByText('Importer ChordPro').count()) === 0 &&
      (await songbookIn.count()) === 1
  );
  await openMenu(page, splitArrow(page, 'chordpro-in'));
  check(
    t('its arrow holds «Hent fra fil…»'),
    (await page.getByRole('menu').getByRole('menuitem').allInnerTexts())
      .map((item) => item.trim())
      .join(' | ') === 'Hent fra fil…'
  );
  check(t("the song book's head with its menu open fits the screen"), await noSidewaysScroll(page));
  await shot(page, phone ? '11-songbook-chordpro-menu-phone' : '11-songbook-chordpro-menu');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('menuitem', { name: 'Hent fra fil…' }).click(),
  ]);
  await chooser.setFiles(file);
  await page.getByTestId('title').waitFor();
  check(
    t('a ChordPro file becomes a new song, with its title'),
    (await page.getByTestId('title').inputValue()) === 'Kaffe på kaia, igjen'
  );
  documents = await stored(page);
  const imported = documents.find((document) => document.title === 'Kaffe på kaia, igjen');
  // The song node keeps a title of its own, which differs; its sections and lines must not.
  const lines = (body) => JSON.stringify(body.root.children[0].children);
  check(
    t('the imported song has the sections and lines of the one it came from'),
    imported && lines(imported.body) === lines(songDocument.body)
  );
  check(
    t('an import is revision 1 and is not saved again by opening it'),
    imported && imported.revision === 1
  );

  // ---- the list
  await page.locator('.office-back').click();
  await page.locator('[data-testid="document"]').first().waitFor();
  const titles = () =>
    page.locator('[data-testid="document"] .office-document-title').allInnerTexts();
  check(
    t('the list has the note and both songs, newest first in each shelf'),
    (await titles()).join(' | ') === 'Dugnad på kaia | Kaffe på kaia, igjen | Kaffe på kaia',
    (await titles()).join(' | ')
  );
  check(t('the list fits the screen'), await noSidewaysScroll(page));
  await shot(page, tag === 'phone' ? '06-list-phone' : '01-list');

  // ---- a song's row: one small button with the same two items; a note's row keeps its Markdown download
  const songRow = page
    .locator('[data-testid="document"]')
    .filter({ has: page.locator('.office-document-title', { hasText: /^Kaffe på kaia$/ }) });
  const noteRow = page.locator('[data-testid="document"]', { hasText: 'Dugnad på kaia' });
  const rowMenu = songRow.getByTestId('chordpro-menu');
  check(
    t("a song's row has a ChordPro button with a name, a note's row has none"),
    (await rowMenu.count()) === 1 &&
      (await page.getByRole('button', { name: 'ChordPro: kopier eller last ned' }).count()) === 2 &&
      (await noteRow.getByTestId('chordpro-menu').count()) === 0 &&
      (await noteRow.getByRole('button', { name: 'Last ned som Markdown' }).count()) === 1
  );
  await openMenu(page, rowMenu);
  const rowItems = page.getByRole('menu').getByRole('menuitem');
  check(
    t('it opens a menu with «Kopier ChordPro» and «Last ned ChordPro»'),
    (await rowItems.allInnerTexts()).map((item) => item.trim()).join(' | ') ===
      'Kopier ChordPro | Last ned ChordPro'
  );
  check(t("the list with a song's menu open fits the screen"), await noSidewaysScroll(page));
  await shot(page, phone ? '12-list-chordpro-menu-phone' : '12-list-chordpro-menu');
  await setClipboard(page, '');
  await page.getByRole('menuitem', { name: 'Kopier ChordPro' }).click();
  await copiedToast(page).waitFor();
  await clipboardFilled(page);
  const fromRow = await clipboard(page);
  await closeToasts(page);
  check(
    t('«Kopier ChordPro» from the row copies that song, read from the store'),
    fromRow.includes('{title: Kaffe på kaia}') &&
      fromRow.includes('[Am]Kaffen er varm på ka[G]feen') &&
      !fromRow.includes('igjen'),
    JSON.stringify(fromRow.slice(0, 60))
  );
  const fromRowFile = await downloadFromMenu(page, rowMenu, 'Last ned ChordPro');
  check(
    t('«Last ned ChordPro» from the row downloads it'),
    fromRowFile.suggestedFilename() === 'Kaffe-pa-kaia.cho' &&
      readFileSync(await fromRowFile.path(), 'utf8') === fromRow
  );
  await page.getByRole('menu').waitFor({ state: 'detached' });
  await rowMenu.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Kopier ChordPro' }).waitFor();
  const firstFocused = await focused(page.getByRole('menuitem', { name: 'Kopier ChordPro' }));
  await page.keyboard.press('ArrowDown');
  const secondFocused = await focused(page.getByRole('menuitem', { name: 'Last ned ChordPro' }));
  await page.keyboard.press('Escape');
  await page.getByRole('menu').waitFor({ state: 'detached' });
  check(
    t("the row's menu works on the keyboard: Enter opens, arrows move, Escape gives focus back"),
    firstFocused && secondFocused && (await focused(rowMenu))
  );

  const [all] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download-all').click(),
  ]);
  const everything = JSON.parse(readFileSync(await all.path(), 'utf8'));
  check(
    t('«Last ned alt» is one JSON file with every document'),
    /^loskontoret-\d{4}-\d{2}-\d{2}\.json$/.test(all.suggestedFilename()) &&
      everything.format === 'loskontoret-export' &&
      everything.documents.length === 3 &&
      everything.documents.every((document) => document.schema === 1 && document.body.root)
  );

  // ---- rename and delete
  const row = page.locator('[data-testid="document"]', { hasText: 'Kaffe på kaia, igjen' });
  await row.getByRole('button', { name: 'Gi nytt navn' }).click();
  await page.getByTestId('rename-title').fill('Siste ferge');
  await page.getByTestId('confirm-rename').click();
  await page.locator('[data-testid="document"]', { hasText: 'Siste ferge' }).waitFor();
  check(
    t('a document is renamed from the list'),
    (await titles()).includes('Siste ferge') && !(await titles()).includes('Kaffe på kaia, igjen')
  );

  await page
    .locator('[data-testid="document"]', { hasText: 'Siste ferge' })
    .getByRole('button', { name: 'Slett' })
    .click();
  check(
    t('deleting asks first'),
    (await page.getByRole('alertdialog', { name: /Slette/ }).innerText()).includes(
      'Slette «Siste ferge»?'
    )
  );
  await page.getByRole('button', { name: 'Avbryt' }).click();
  check(t('cancelling keeps it'), (await stored(page)).length === 3);
  await page
    .locator('[data-testid="document"]', { hasText: 'Siste ferge' })
    .getByRole('button', { name: 'Slett' })
    .click();
  await page.getByTestId('confirm-delete').click();
  await page
    .locator('[data-testid="document"]', { hasText: 'Siste ferge' })
    .waitFor({ state: 'detached' });
  check(
    t('confirming deletes it, from the browser too'),
    (await stored(page)).length === 2 &&
      (await titles()).join(' | ') === 'Dugnad på kaia | Kaffe på kaia'
  );

  // ---- two tabs on one document
  const noteId = (await stored(page)).find((document) => document.kind === 'note').id;
  await page.goto(`${base}#/d/${noteId}`);
  const other = await context.newPage();
  await other.goto(`${base}#/d/${noteId}`);
  await other.locator('.office-note').click();
  await other.keyboard.press('Control+End');
  await other.keyboard.type(' og saft');
  await saved(other).waitFor();
  await page.locator('.office-note').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' og boller');
  // Leaving before the debounce: the save is tried first, and it is a conflict.
  await page.locator('.office-back').click();
  await page.waitForTimeout(400);
  check(
    t('leaving with a save that conflicts stays on the page'),
    (await page.getByTestId('conflict').count()) === 1 &&
      (await page.locator('.office-note').innerText()).includes('og boller') &&
      (await page.evaluate(() => location.hash)).includes(noteId)
  );
  check(t('and says how to leave anyway'), (await page.getByTestId('leave-anyway').count()) === 1);
  check(
    t('a save from a stale revision is a conflict, and nothing is overwritten'),
    JSON.stringify((await stored(page)).find((document) => document.id === noteId).body).includes(
      'og saft'
    ) && !JSON.stringify(await stored(page)).includes('og boller')
  );

  // The copy cannot be stored either: the browser's storage is full.
  await page.evaluate(() => {
    window.realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('loskontoret:doc:'))
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      return window.realSetItem.call(this, key, value);
    };
  });
  await page.getByTestId('keep-mine').click();
  await page.waitForTimeout(400);
  const alerts = (await page.getByRole('alert').allInnerTexts()).join(' ');
  check(
    t('a copy that cannot be stored says so, and the text stays on the page'),
    alerts.includes('fikk ikke lagret') &&
      (await page.locator('.office-note').innerText()).includes('og boller') &&
      (await page.getByTestId('conflict').count()) === 1 &&
      (await stored(page)).length === 2,
    alerts
  );
  await page.evaluate(() => {
    Storage.prototype.setItem = window.realSetItem;
  });
  await page.getByTestId('keep-mine').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="title"]')?.value.endsWith('(kopi)')
  );
  check(
    t("«Behold min som kopi» makes a copy with this tab's text"),
    (await page.locator('.office-note').innerText()).includes('og boller') &&
      (await stored(page)).length === 3
  );
  await saved(page).waitFor();
  await other.close();

  // ---- a checklist: made by the toolbar and by typing, ticked by a click, kept through a reload
  await page.locator('.office-brand').click();
  await page.getByTestId('new-note').click();
  await page.getByTestId('title').fill('Pakkeliste');
  const list = page.locator('.office-note');
  await list.click();
  await page.locator('.office-toolbar [data-item="check"]').click();
  await page.keyboard.type('hansker');
  await page.keyboard.press('Enter');
  await page.keyboard.type('termos');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('[ ] regnjakke');
  const items = list.locator('ul.office-checklist > li');
  check(
    t("the toolbar's «Sjekkliste» and a typed [ ] both make checklist items"),
    (await items.count()) === 3 &&
      (await list.locator('li.office-unchecked').count()) === 3 &&
      (await page.locator('.office-toolbar [data-item="check"]').getAttribute('aria-label')) ===
        'Sjekkliste',
    String(await items.count())
  );
  await items.nth(1).click({ position: { x: 8, y: 12 } });
  check(
    t("a click on an item's box ticks it"),
    (await items.nth(1).getAttribute('aria-checked')) === 'true' &&
      (await list.locator('li.office-checked').count()) === 1
  );
  await saved(page).waitFor();
  const checklistId = (await stored(page)).find((document) => document.title === 'Pakkeliste').id;
  const ticks = async () =>
    JSON.stringify((await stored(page)).find((document) => document.id === checklistId).body)
      .match(/"checked":(true|false)/g)
      .join(',');
  check(
    t('the ticks are in the stored JSON'),
    (await ticks()) === '"checked":false,"checked":true,"checked":false',
    await ticks()
  );
  await shot(page, tag === 'phone' ? '08-checklist-phone' : '07-checklist');
  await page.reload();
  await list.waitFor();
  check(
    t('after a reload the checklist is there, with its tick'),
    (await items.count()) === 3 &&
      (await items.nth(1).getAttribute('aria-checked')) === 'true' &&
      (await items.nth(0).getAttribute('aria-checked')) === 'false'
  );
  await items.nth(1).click({ position: { x: 8, y: 12 } });
  await items.nth(0).click({ position: { x: 8, y: 12 } });
  await saved(page).waitFor();
  check(
    t('a tick can be taken away again, and another set'),
    (await ticks()) === '"checked":true,"checked":false,"checked":false',
    await ticks()
  );
  const [listMarkdown] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download').click(),
  ]);
  const listText = readFileSync(await listMarkdown.path(), 'utf8');
  check(
    t('the checklist downloads as Markdown with its boxes'),
    listText.includes('- [x] hansker\n- [ ] termos\n- [ ] regnjakke'),
    JSON.stringify(listText)
  );
  check(t('the checklist fits the screen'), await noSidewaysScroll(page));

  // ---- a link: made with the link editor, changed, refused when unsafe, removed
  await list.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Se fergetidene');
  await page.keyboard.press('Shift+Control+ArrowLeft');
  await page.locator('.office-toolbar [data-item="link"]').click();
  const linkEditor = page.locator('.office-link');
  const address = linkEditor.locator('.scribo-link-editor-input');
  await address.waitFor();
  check(
    t('«Lenke» asks for the address in a labelled field, in Bokmål'),
    (await linkEditor.innerText()).includes('Lenkeadresse') &&
      (await address.evaluate((input) => input === document.activeElement))
  );
  await address.fill('javascript:alert(1)');
  await page.keyboard.press('Enter');
  check(
    t('an address that is not safe is refused, and no link is made'),
    (await linkEditor.locator('.scribo-link-editor-error').innerText()).includes(
      'Adressen kan ikke brukes'
    ) && (await list.locator('a').count()) === 0
  );
  await address.fill('example.com/ferge');
  if (tag === 'desktop') await shot(page, '08-link-editor');
  await page.keyboard.press('Enter');
  const anchor = list.locator('a');
  await anchor.waitFor();
  check(
    t('a typed address becomes a link on the selected word, with https added'),
    (await anchor.innerText()) === 'fergetidene' &&
      (await anchor.getAttribute('href')) === 'https://example.com/ferge',
    await anchor.getAttribute('href')
  );
  await anchor.click();
  await linkEditor.locator('.scribo-link-editor-url').waitFor();
  check(
    t('with the caret in the link its address is shown, to open, change or remove'),
    (await linkEditor.locator('.scribo-link-editor-url').innerText()).includes(
      'https://example.com/ferge'
    ) &&
      (await linkEditor.locator('.scribo-link-editor-edit').innerText()) === 'Endre' &&
      (await linkEditor.locator('.scribo-link-editor-remove').innerText()) === 'Fjern lenka'
  );
  if (tag === 'phone') await shot(page, '09-link-phone');
  await linkEditor.locator('.scribo-link-editor-edit').click();
  await address.fill('https://example.com/rutetider');
  await linkEditor.locator('.scribo-link-editor-save').click();
  await page.waitForFunction(
    () =>
      document.querySelector('.office-note a')?.getAttribute('href') ===
      'https://example.com/rutetider'
  );
  await saved(page).waitFor();
  const storedNote = async () =>
    JSON.stringify((await stored(page)).find((document) => document.id === checklistId).body);
  check(
    t('a changed address is saved'),
    (await storedNote()).includes('https://example.com/rutetider') &&
      !(await storedNote()).includes('example.com/ferge')
  );
  await page.reload();
  await list.waitFor();
  check(
    t('after a reload the link is there'),
    (await list.locator('a').getAttribute('href')) === 'https://example.com/rutetider'
  );
  const [linkMarkdown] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download').click(),
  ]);
  check(
    t('the link is in the Markdown'),
    readFileSync(await linkMarkdown.path(), 'utf8').includes(
      'Se [fergetidene](https://example.com/rutetider)'
    )
  );
  await list.locator('a').click();
  await linkEditor.locator('.scribo-link-editor-remove').click();
  await page.waitForFunction(() => !document.querySelector('.office-note a'));
  await saved(page).waitFor();
  check(
    t('removing the link leaves the words'),
    (await list.innerText()).includes('Se fergetidene') &&
      !(await storedNote()).includes('"type":"link"')
  );
  check(t('the note with the link editor fits the screen'), await noSidewaysScroll(page));
  await page.locator('.office-back').click();
  await page.locator('[data-testid="document"]').first().waitFor();

  // ---- ChordPro written the Nordic way: H is told from the file, a bare B is asked about
  const folder = mkdtempSync(join(tmpdir(), 'loskontoret-'));
  const nordic = join(folder, 'nordisk.cho');
  writeFileSync(
    nordic,
    '{title: Regn over kaia}\n{key: Hm}\n{start_of_verse: Vers 1}\n[Hm]Regn over [H7]kaia, [Em]måka [B]venter\n{end_of_verse}\n'
  );
  await page.getByTestId('chordpro-file').setInputFiles(nordic);
  await page.getByTestId('title').waitFor();
  await page.locator('.office-song .scribo-chords-chord').first().waitFor({ state: 'attached' });
  const nordicSong = (await stored(page)).find((document) => document.title === 'Regn over kaia');
  const nordicJson = JSON.stringify(nordicSong.body);
  check(
    t('a file with H is read as Nordic without asking, and stored in English names'),
    (await page.getByTestId('title').inputValue()) === 'Regn over kaia' &&
      chordsOf(nordicJson).join(' ') === 'Bm B7 Em Bb' &&
      nordicSong.body.root.children[0].meta.key === 'Bm',
    `${chordsOf(nordicJson).join(' ')} / ${nordicSong.body.root.children[0].meta.key}`
  );
  const shownChords = (await page.locator('.office-song .scribo-chords-chord').allInnerTexts()).map(
    (chord) => chord.trim()
  );
  check(
    t('and is shown with H again'),
    shownChords.join(' ') === 'Hm H7 Em Bb' &&
      (await page.getByTestId('song-key').inputValue()) === 'Hm',
    shownChords.join(' ')
  );
  if (tag === 'desktop') await shot(page, '09-import-nordic');
  await page.locator('.office-back').click();
  await page.locator('[data-testid="document"]').first().waitFor();

  const bare = join(folder, 'bare-b.cho');
  writeFileSync(bare, '{title: Måka}\n{key: B}\n[Gm]Måka sitter på [F]kaia\n');
  await page.getByTestId('chordpro-file').setInputFiles(bare);
  await page.getByTestId('b-is-nordic').waitFor();
  check(
    t('a B in the key alone is asked about'),
    (await page.getByRole('dialog').innerText()).includes('Hva betyr B i denne sangen?')
  );
  await shot(page, tag === 'phone' ? '10-import-b-phone' : '10-import-b');
  await page.getByTestId('b-is-nordic').click();
  await page.getByTestId('title').waitFor();
  const bareSong = (await stored(page)).find((document) => document.title === 'Måka');
  check(
    t('answered «B er Bb», the key is stored as Bb'),
    bareSong && bareSong.body.root.children[0].meta.key === 'Bb',
    String(bareSong && bareSong.body.root.children[0].meta.key)
  );
  await page.locator('.office-back').click();
  await page.locator('[data-testid="document"]').first().waitFor();

  const empty = join(folder, 'tom.cho');
  writeFileSync(empty, '{title: Bare en tittel}\n{key: G}\n');
  const before = (await stored(page)).length;
  await page.getByTestId('chordpro-file').setInputFiles(empty);
  await page.getByText('Fant ingen sang i fila.').waitFor();
  check(
    t('a file with no song lines says so and makes no document'),
    (await stored(page)).length === before
  );

  // ---- «Lim inn ChordPro»: a song pasted as text, with a preview
  const openPaste = async () => {
    await splitMain(page, 'chordpro-in').click();
    await page.getByTestId('paste-dialog').waitFor();
  };
  const pasteField = page.getByLabel('Lim inn ChordPro eller akkorder over tekst');
  const preview = page.getByTestId('paste-preview');
  const create = page.getByTestId('paste-create');
  await openPaste();
  check(
    t('the paste dialog has a labelled text field, focused, and nothing to make yet'),
    (await pasteField.count()) === 1 &&
      (await focused(pasteField)) &&
      (await create.isDisabled()) &&
      (await preview.getAttribute('data-status')) === 'blank'
  );
  await pasteField.fill('Kjære naboer.\nVi har dugnad på kaia lørdag klokka ti.');
  await page.getByText('Fant ingen sang her').waitFor();
  check(
    t('prose is no song, and says so plainly'),
    (await preview.getAttribute('data-status')) === 'no-song' && (await create.isDisabled())
  );
  const overLyrics = [
    'Vers 1',
    'G             D',
    'Ferga går fra kaia klokka ni',
    'Em            C',
    'måkene følger henne ut',
    '',
    'Refreng',
    'G       D      G',
    'Havna i Losvik sover',
  ].join('\n');
  await pasteField.fill(overLyrics);
  await preview.locator('.scribo-chords-reader').waitFor();
  const previewText = await preview.innerText();
  const previewChords = (await preview.locator('.scribo-chords-reader-chord').allInnerTexts())
    .map((chord) => chord.trim())
    .filter(Boolean);
  check(
    t('chords over lyrics get a preview: title, sections, chords over the words'),
    (await page.getByTestId('paste-title').innerText()) === 'Sang uten tittel' &&
      /vers 1/i.test(previewText) &&
      /refreng/i.test(previewText) &&
      previewText.includes('Havna i Losvik sover'.slice(0, 5)) &&
      previewChords.join(' ') === 'G D Em C G D G' &&
      (await create.isEnabled()),
    previewChords.join(' ')
  );
  check(t('the paste dialog with a preview fits the screen'), await noSidewaysScroll(page));
  await shot(page, phone ? '15-paste-preview-phone' : '15-paste-preview');
  await create.click();
  await page.getByTestId('title').waitFor();
  const pasted = (await stored(page)).find(
    (document) =>
      document.title === 'Sang uten tittel' && JSON.stringify(document.body).includes('Havna')
  );
  check(
    t('«Lag sang» makes it a song, at revision 1'),
    Boolean(pasted) &&
      pasted.revision === 1 &&
      chordsOf(JSON.stringify(pasted.body)).join(' ') === 'G D Em C G D G',
    pasted && chordsOf(JSON.stringify(pasted.body)).join(' ')
  );
  await page.locator('.office-back').click();
  await page.locator('[data-testid="document"]').first().waitFor();

  // From the clipboard, by its button only; ChordPro with a bare B asks first, as a file does.
  await openPaste();
  await setClipboard(
    page,
    '{title: Måka på brygga}\n{key: B}\n[Gm]Måka sitter på [F]brygga i Losvik\n'
  );
  await page.getByTestId('paste-clipboard').click();
  await page.getByTestId('paste-b').waitFor();
  check(
    t('«Lim inn fra utklippstavla» fills the field'),
    (await pasteField.inputValue()).startsWith('{title: Måka på brygga}')
  );
  check(
    t('a bare B is asked about, with a preview meanwhile, and nothing is made until answered'),
    (await page.getByTestId('paste-b').innerText()).includes('Hva betyr B i denne sangen?') &&
      (await page.getByTestId('paste-title').innerText()) === 'Måka på brygga' &&
      (await create.isDisabled())
  );
  await page.getByTestId('paste-b-is-nordic').click();
  await create.click();
  await page.getByTestId('title').waitFor();
  const brygga = (await stored(page)).find((document) => document.title === 'Måka på brygga');
  check(
    t("answered «B er Bb», the pasted song's key is stored as Bb"),
    brygga && brygga.body.root.children[0].meta.key === 'Bb',
    String(brygga && brygga.body.root.children[0].meta.key)
  );
  await page.locator('.office-back').click();
  await page.locator('[data-testid="document"]').first().waitFor();
  await openPaste();
  await page.getByRole('button', { name: 'Avbryt' }).click();
  await page.getByTestId('paste-dialog').waitFor({ state: 'detached' });
  check(
    t('«Avbryt» closes the paste dialog and makes nothing'),
    (await stored(page)).filter((document) => document.title === 'Sang uten tittel').length === 1
  );

  // ---- a song's title is the document's, in the reader and in play mode, and on the song itself
  await page.locator('[data-testid="document"] a', { hasText: 'Regn over kaia' }).click();
  await page.getByTestId('title').fill('Regn over brygga');
  await saved(page).waitFor();
  const renamed = (await stored(page)).find((document) => document.title === 'Regn over brygga');
  check(
    t('a title changed on the page is written to the song as well'),
    renamed && renamed.body.root.children[0].title === 'Regn over brygga',
    String(renamed && renamed.body.root.children[0].title)
  );
  await page.getByTestId('play').click();
  check(
    t("play mode shows the document's title"),
    (await page.locator('.scribo-chords-play').innerText()).includes('Regn over brygga')
  );
  await page.keyboard.press('Escape');

  // ---- the words for a new section follow the language, while the editor stays as it is
  const lastLine = page.locator('.office-song .scribo-chords-line').last();
  await page.getByRole('button', { name: 'English' }).click();
  await lastLine.click();
  await page.getByRole('button', { name: '+ Chorus' }).click();
  await page.getByRole('button', { name: 'Norsk' }).click();
  await page.locator('.office-song .scribo-chords-line').last().click();
  await page.getByRole('button', { name: '+ Bro' }).click();
  const headings = (await page.locator('.office-song').innerText()).toLowerCase();
  check(
    t('a section added in English is «Chorus», one added back in Bokmål is «Bro»'),
    headings.includes('chorus') &&
      headings.includes('bro') &&
      headings.includes('vers 1') &&
      headings.includes('regn over'),
    headings.replace(/\n/g, ' / ')
  );
  await saved(page).waitFor();

  // ---- English
  await page.locator('.office-brand').click();
  await page.getByRole('button', { name: 'English' }).click();
  check(
    t('the language switch gives English'),
    (await page.locator('h1').innerText()) === 'Los Office' &&
      (await page.getByTestId('only-you').innerText()).includes('Only you see this')
  );
  await page.reload();
  check(
    t('and it is remembered'),
    (await page.locator('h1').innerText()) === 'Los Office' &&
      (await page.evaluate(() => document.documentElement.lang)) === 'en'
  );

  check(t('no errors in the console'), errors.length === 0, errors.join(' | '));
  await context.close();
}

/** A song's body as the app stores it, made by the chords package itself. */
async function songBody(chordPro) {
  const appRequire = createRequire(join(ROOT, 'package.json'));
  const chords = await import(pathToFileURL(appRequire.resolve('@eventuras/scribo-chords')).href);
  const music = await import(
    pathToFileURL(appRequire.resolve('@eventuras/scribo-music-core/song')).href
  );
  return chords.stateOfSong(music.parseChordPro(chordPro));
}

const text = (value) => ({
  type: 'text',
  text: value,
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  version: 1,
});
const element = (type, children, extra = {}) => ({
  type,
  children,
  direction: null,
  format: '',
  indent: 0,
  version: 1,
  ...extra,
});

/**
 * The page a public link opens, as a host serves it: the app's own page with
 * `los-office:public-api` instead of `los-office:api`, and a public API that
 * Playwright answers. Checks that the app reads the one document the token
 * opens, sends the token in a header and nowhere else, sends no cookie, keeps
 * nothing, cannot change it, and says plainly when a link is broken.
 */
async function publicScenario(browser, base, viewport, tag) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: 'nb-NO' });
  // A cookie for the host, as a signed-in citizen has: the public page must not send it.
  await context.addCookies([{ name: '__session', value: 'signed-in', url: base }]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    // A broken link's 404 and the failing host's 500 are answers this scenario asks for.
    if (message.type() === 'error' && !/status of (404|500)\b/.test(message.text()))
      errors.push(message.text());
  });
  const t = (name) => `${tag}: public link: ${name}`;

  const index = await (await fetch(base)).text();
  const pageOf = (lang) =>
    index
      .replace(/<html[^>]*>/i, `<html lang="${lang}">`)
      .replace(
        /<\/head>/i,
        [
          '<meta name="los-office:public-api" content="/api/v1/office/public" />',
          '<meta name="los-office:host" content="Mitt Losvik" />',
          `<meta name="los-office:home" content="/${lang}" />`,
          `<link rel="alternate" hreflang="nb" href="${base}delt" />`,
          `<link rel="alternate" hreflang="en" href="${base}shared" />`,
          '</head>',
        ].join('\n')
      );
  await page.route(/\/delt$/, (route) =>
    route.fulfill({ contentType: 'text/html', body: pageOf('nb') })
  );
  await page.route(/\/shared$/, (route) =>
    route.fulfill({ contentType: 'text/html', body: pageOf('en') })
  );

  const token = (letter) => letter.repeat(43);
  const note = {
    schema: 1,
    kind: 'note',
    title: 'Handleliste',
    revision: 3,
    updatedAt: '2026-12-06T10:00:00.000Z',
    body: {
      root: element('root', [
        element('paragraph', [
          text('Til hytta på lørdag. '),
          element('link', [text('Ferjetidene')], {
            url: 'https://example.org/ferje',
            rel: 'noreferrer',
            target: null,
            title: null,
          }),
        ]),
        element(
          'list',
          [
            element('listitem', [text('Kjøp agn')], { checked: false, value: 1 }),
            element('listitem', [text('Hent nøkkel')], { checked: true, value: 2 }),
          ],
          { listType: 'check', start: 1, tag: 'ul' }
        ),
      ]),
    },
  };
  const song = {
    schema: 1,
    kind: 'song',
    title: 'Fergevisa',
    revision: 1,
    updatedAt: '2026-12-05T10:00:00.000Z',
    body: await songBody('{title: Fergevisa}\n{key: G}\n[G]Ferga går fra [D]kaia klokka [G]ni\n'),
  };
  const documents = new Map([
    [token('N'), note],
    [token('S'), song],
    [token('F'), { ...note, schema: 2 }],
  ]);
  let failing = false;
  const asked = [];
  await page.route(/\/api\/v1\/office\/public/, async (route) => {
    const request = route.request();
    const headers = await request.allHeaders();
    asked.push({ url: request.url(), method: request.method(), headers });
    if (failing)
      return route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: '{"error":"server"}',
      });
    const document = documents.get(headers['office-share-token'] ?? '');
    if (!document)
      return route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: '{"error":"not_found"}',
      });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ document }),
    });
  });

  // ---- a note
  await page.goto(`${base}delt#${token('N')}`);
  await page.getByTestId('read-title').waitFor();
  check(
    t('the note opens, its title a heading'),
    (await page.getByTestId('read-title').innerText()) === 'Handleliste'
  );
  check(
    t('it says anyone with the link can read'),
    (await page.getByTestId('public-note').innerText()).includes('Alle med lenka kan lese')
  );
  check(t("the tab says only the app's name"), (await page.title()) === 'Loskontoret');
  check(
    t('nothing on it can be edited'),
    (await page.locator('[contenteditable="true"]').count()) === 0
  );
  check(
    t('no list, no share button, no «Bare du»'),
    (await page.getByTestId('share').count()) === 0 &&
      (await page.getByTestId('only-you').count()) === 0 &&
      (await page.getByText('Nytt notat').count()) === 0
  );
  const box = page.locator('li[role="checkbox"]').first();
  const before = await box.getAttribute('aria-checked');
  const bounds = await box.boundingBox();
  if (bounds) await page.mouse.click(bounds.x + 4, bounds.y + bounds.height / 2);
  check(
    t('a checklist box does not tick'),
    before === 'false' && (await box.getAttribute('aria-checked')) === 'false',
    String(before)
  );
  const link = page.locator('a[href="https://example.org/ferje"]');
  check(
    t('a link opens apart, with no referrer'),
    (await link.getAttribute('target')) === '_blank' &&
      /noopener/.test((await link.getAttribute('rel')) ?? '') &&
      /noreferrer/.test((await link.getAttribute('rel')) ?? ''),
    String(await link.getAttribute('rel'))
  );
  const first = asked[0];
  check(
    t('the token goes in a header, never in the address'),
    Boolean(first) &&
      first.headers['office-share-token'] === token('N') &&
      !first.url.includes(token('N')) &&
      first.method === 'GET',
    first?.url
  );
  check(
    t('no cookie is sent with it'),
    asked.every((request) => !request.headers.cookie),
    asked.map((request) => request.headers.cookie).join(',')
  );
  check(
    t('the way back goes to the host'),
    (await page.getByTestId('host-home').innerText()) === 'Til Mitt Losvik'
  );
  check(
    t('it keeps nothing in the browser'),
    (await page.evaluate(() => localStorage.length)) === 0
  );
  check(t('the note fits the screen'), await noSidewaysScroll(page));
  await shot(page, `${tag}-public-note`);

  // ---- a song, by a new hash on the same page
  await page.evaluate((next) => (window.location.hash = next), token('S'));
  await page.getByTestId('reader').waitFor();
  check(
    t('a song opens in the reader on a new hash'),
    (await page.getByTestId('read-title').innerText()) === 'Fergevisa' &&
      (await page.getByTestId('reader').innerText()).includes('kaia')
  );
  check(
    t('with its key and play mode, and no editor'),
    (await page.getByTestId('shown-key').innerText()).includes('G') &&
      (await page.getByTestId('play').count()) === 1 &&
      (await page.locator('[contenteditable="true"]').count()) === 0
  );
  check(t('the song fits the screen'), await noSidewaysScroll(page));
  await shot(page, `${tag}-public-song`);

  // ---- English: the other page, with the same link
  await page.getByRole('button', { name: 'English' }).click();
  await page.waitForURL(/\/shared#/);
  await page.getByTestId('read-title').waitFor();
  check(
    t('English keeps the link'),
    page.url().endsWith(`/shared#${token('S')}`) &&
      (await page.getByTestId('read-title').innerText()) === 'Fergevisa'
  );
  check(
    t('and speaks English'),
    (await page.getByTestId('public-note').innerText()).includes('Anyone with the link can read') &&
      (await page.title()) === 'Los Office'
  );
  await shot(page, `${tag}-public-song-en`);

  // ---- a broken link: unknown, revoked, cut short, or none
  for (const [name, hash] of [
    ['an unknown token', token('X')],
    ['a token cut short', token('N').slice(1)],
    ['no token', ''],
  ]) {
    await page.goto(`${base}delt#${hash}`);
    await page.locator('[data-testid="public-page"][data-status="broken"]').waitFor();
    check(
      t(`${name} says the link does not work`),
      (await page.getByText('Denne lenka virker ikke (lenger)').count()) === 1
    );
  }
  check(
    t('a token of the wrong shape is never sent'),
    !asked.some((request) => request.headers['office-share-token'] === token('N').slice(1))
  );
  documents.delete(token('N'));
  await page.goto(`${base}delt#${token('N')}`);
  await page.locator('[data-testid="public-page"][data-status="broken"]').waitFor();
  check(
    t('a revoked link says the same'),
    (await page.getByText('Denne lenka virker ikke (lenger)').count()) === 1 &&
      (await page.getByTestId('read-title').count()) === 0
  );
  check(t('the broken link fits the screen'), await noSidewaysScroll(page));
  await shot(page, `${tag}-public-revoked`);

  // ---- a newer document, and a host that fails
  await page.goto(`${base}delt#${token('F')}`);
  await page.locator('[data-testid="public-page"][data-status="unreadable"]').waitFor();
  check(
    t('a document of a newer schema cannot be shown'),
    (await page.getByText('Dokumentet kan ikke vises').count()) === 1
  );
  failing = true;
  await page.goto(`${base}delt#${token('S')}`);
  await page.locator('[data-testid="public-page"][data-status="unreachable"]').waitFor();
  check(
    t('a failing host offers «Prøv igjen»'),
    (await page.getByTestId('open-again').count()) === 1
  );
  failing = false;
  await page.getByTestId('open-again').click();
  await page.getByTestId('reader').waitFor();
  check(
    t('and trying again opens it'),
    (await page.getByTestId('read-title').innerText()) === 'Fergevisa'
  );

  check(t('no errors in the console'), errors.length === 0, errors.join(' | '));
  await context.close();
}

/**
 * A song someone shared with the reader, served by a host: the list's «Delt
 * med meg» and the song's own page, against an API the script answers. Both
 * offer the same ChordPro actions as one's own song, since both only read.
 */
async function sharedScenario(browser, base, viewport, tag) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    acceptDownloads: true,
    locale: 'nb-NO',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const t = (name) => `${tag}: shared song: ${name}`;

  const index = await (await fetch(base)).text();
  const hosted = index.replace(
    /<\/head>/i,
    [
      '<meta name="los-office:api" content="/api/v1/office" />',
      '<meta name="los-office:host" content="Mitt Losvik" />',
      '</head>',
    ].join('\n')
  );
  await page.route(/\/hosted$/, (route) =>
    route.fulfill({ contentType: 'text/html', body: hosted })
  );
  const chordPro = '{title: Fergevisa}\n{key: G}\n[G]Ferga går fra [D]kaia klokka [G]ni\n';
  const whose = {
    access: 'read',
    owner: 'Ola Nordmann',
    groups: [{ id: 'g1', name: 'Familien Losvik' }],
  };
  const envelope = {
    id: 'shared-song',
    schema: 1,
    kind: 'song',
    title: 'Fergevisa',
    revision: 2,
    updatedAt: '2026-12-05T10:00:00.000Z',
    ...whose,
  };
  const document = { ...envelope, body: await songBody(chordPro) };
  await page.route(/\/api\/v1\/office\/docs(\/[^/]+)?$/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/docs'))
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ documents: [], shared: [envelope] }),
      });
    if (url.pathname.endsWith('/docs/shared-song'))
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ document }) });
    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: '{"error":"not_found"}',
    });
  });

  await page.goto(`${base}hosted`);
  const row = page.getByTestId('shared-document');
  await row.waitFor();
  const rowMenu = row.getByTestId('chordpro-menu');
  check(
    t('its row in «Delt med meg» has the ChordPro button'),
    (await rowMenu.count()) === 1 &&
      (await row.getByRole('button', { name: 'ChordPro: kopier eller last ned' }).count()) === 1
  );
  await openMenu(page, rowMenu);
  check(
    t('with «Kopier ChordPro» and «Last ned ChordPro»'),
    (await page.getByRole('menu').getByRole('menuitem').allInnerTexts())
      .map((item) => item.trim())
      .join(' | ') === 'Kopier ChordPro | Last ned ChordPro'
  );
  await setClipboard(page, '');
  await page.getByRole('menuitem', { name: 'Kopier ChordPro' }).click();
  await copiedToast(page).waitFor();
  await clipboardFilled(page);
  const copied = await clipboard(page);
  check(
    t('«Kopier ChordPro» from the row copies it'),
    copied.includes('{title: Fergevisa}') &&
      copied.includes('[G]Ferga går fra [D]kaia klokka [G]ni'),
    JSON.stringify(copied.slice(0, 60))
  );
  await closeToasts(page);
  const fromRow = await downloadFromMenu(page, rowMenu, 'Last ned ChordPro');
  check(
    t('«Last ned ChordPro» from the row downloads it'),
    fromRow.suggestedFilename() === 'Fergevisa.cho' &&
      readFileSync(await fromRow.path(), 'utf8') === copied
  );
  check(t('the list fits the screen'), await noSidewaysScroll(page));

  await page.getByRole('menu').waitFor({ state: 'detached' });
  await row.locator('a').click();
  await page.getByTestId('reader').waitFor();
  check(
    t('its page has «Kopier ChordPro», with its arrow, and no editor'),
    (await splitMain(page, 'chordpro').innerText()).includes('Kopier ChordPro') &&
      (await splitArrow(page, 'chordpro').getAttribute('aria-label')) === 'Flere ChordPro-valg' &&
      (await page.locator('[contenteditable="true"]').count()) === 0
  );
  await setClipboard(page, '');
  await splitMain(page, 'chordpro').click();
  await copiedToast(page).waitFor();
  await clipboardFilled(page);
  check(
    t('«Kopier ChordPro» on its page copies the same text'),
    (await clipboard(page)) === copied
  );
  await closeToasts(page);
  const fromPage = await downloadFromMenu(page, splitArrow(page, 'chordpro'), 'Last ned ChordPro');
  check(
    t('and «Last ned ChordPro» under the arrow downloads it'),
    fromPage.suggestedFilename() === 'Fergevisa.cho' &&
      readFileSync(await fromPage.path(), 'utf8') === copied
  );
  check(t('its page fits the screen'), await noSidewaysScroll(page));

  check(t('no errors in the console'), errors.length === 0, errors.join(' | '));
  await context.close();
}

/**
 * The share dialog's public link, as a signed-in owner sees it, against an API
 * the script answers as a host does: a link made is shown, and shown again
 * with «Kopier lenke» each time the dialog opens; a link the host can't show
 * again (made before it could) says so and offers «Lag ny lenke»; a host that
 * can't make links says why, and the link it has is still on.
 */
async function shareScenario(browser, base, viewport, tag) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    locale: 'nb-NO',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    // The host's 503 for a link it can't make is an answer this scenario asks for.
    if (message.type() === 'error' && !/status of 503\b/.test(message.text()))
      errors.push(message.text());
  });
  const t = (name) => `${tag}: share link: ${name}`;

  const index = await (await fetch(base)).text();
  const hosted = index.replace(
    /<\/head>/i,
    [
      '<meta name="los-office:api" content="/api/v1/office" />',
      '<meta name="los-office:public-page" content="/nb/loskontoret/delt" />',
      '<meta name="los-office:host" content="Mitt Losvik" />',
      '</head>',
    ].join('\n')
  );
  await page.route(/\/hosted$/, (route) =>
    route.fulfill({ contentType: 'text/html', body: hosted })
  );

  const body = { root: element('root', [element('paragraph', [text('Til hytta på lørdag.')])]) };
  const doc = (id, title) => ({
    id,
    schema: 1,
    kind: 'note',
    title,
    revision: 1,
    updatedAt: '2026-12-06T10:00:00.000Z',
  });
  const docs = [doc('fresh-note', 'Handleliste'), doc('old-note', 'Ferjetider')];
  // What the host keeps: each document's link, its token (null: one it can't show again), and whether it can make links.
  const links = new Map([['old-note', { createdAt: '2026-11-20T09:30:00.000Z', token: null }]]);
  let canMake = true;
  let made = 0;
  const sharingOf = (id) => ({
    groups: [{ id: 'g1', name: 'Familien Losvik', shared: false }],
    link: links.has(id) ? { ...links.get(id), token: canMake ? links.get(id).token : null } : null,
    mayMakeLink: canMake,
    ...(canMake ? {} : { linkRefusal: 'unavailable' }),
  });
  const reply = (route, status, value) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) });
  await page.route(/\/api\/v1\/office\/docs(\/.*)?$/, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1/office/docs', '');
    if (path === '' && request.method() === 'GET')
      return reply(route, 200, {
        documents: docs.map((d) => ({ ...d, sharing: { groups: [], link: links.has(d.id) } })),
        shared: [],
      });
    const [, id, rest] = /^\/([^/]+)(.*)$/.exec(path) ?? [];
    if (!docs.some((d) => d.id === id)) return reply(route, 404, { error: 'not_found' });
    if (rest === '' && request.method() === 'GET')
      return reply(route, 200, {
        document: { ...docs.find((d) => d.id === id), body, access: 'own' },
      });
    if (rest === '/sharing' && request.method() === 'GET')
      return reply(route, 200, { sharing: sharingOf(id) });
    if (rest === '/sharing/link' && request.method() === 'POST') {
      if (!canMake) return reply(route, 503, { error: 'link_unavailable' });
      const token = String.fromCharCode(65 + made++).repeat(43);
      links.set(id, { createdAt: new Date(Date.UTC(2026, 11, 8, 9, made)).toISOString(), token });
      return reply(route, 201, { sharing: sharingOf(id), token });
    }
    if (rest === '/sharing/link' && request.method() === 'DELETE') {
      links.delete(id);
      return reply(route, 200, { sharing: sharingOf(id) });
    }
    return reply(route, 405, { error: 'method_not_allowed' });
  });

  const rowOf = (title) => page.getByTestId('document').filter({ hasText: title });
  const dialog = page.getByTestId('share-dialog');
  const open = async (title) => {
    await rowOf(title).getByTestId('share').click();
    await dialog.getByTestId('share-link').waitFor();
  };
  const close = async () => {
    await page.getByTestId('share-done').click();
    await dialog.waitFor({ state: 'detached' });
  };
  const addressOf = (letter) => `${new URL(base).origin}/nb/loskontoret/delt#${letter.repeat(43)}`;

  await page.goto(`${base}hosted`);
  await rowOf('Handleliste').waitFor();

  // ---- a link made, shown, and shown again
  await open('Handleliste');
  check(
    t('with no link, «Lag lenke»'),
    (await dialog.getByTestId('share-link-make').count()) === 1 &&
      (await dialog.getByTestId('share-link-address').count()) === 0
  );
  await dialog.getByTestId('share-link-make').click();
  await dialog.getByTestId('share-link-address').waitFor();
  check(
    t('the link made is shown'),
    (await dialog.getByTestId('share-link-address').inputValue()) === addressOf('A')
  );
  check(
    t('with «Kopier lenke»'),
    (await dialog.getByTestId('share-link-copy').innerText()).includes('Kopier lenke')
  );
  await close();
  await open('Handleliste');
  await dialog.getByTestId('share-link-address').waitFor();
  check(
    t('opened again, the same link is shown again'),
    (await dialog.getByTestId('share-link-address').inputValue()) === addressOf('A')
  );
  // The dialog fades in: let it settle before a screenshot.
  await page.waitForTimeout(400);
  await shot(page, `${tag}-share-link-again`);
  await setClipboard(page, '');
  await dialog.getByTestId('share-link-copy').click();
  await clipboardFilled(page);
  check(t('and «Kopier lenke» copies it'), (await clipboard(page)) === addressOf('A'));
  check(
    t("with «Lag ny lenke» and «Slå av lenka», and no line that it can't be shown"),
    (await dialog.getByTestId('share-link-new').count()) === 1 &&
      (await dialog.getByTestId('share-link-off').count()) === 1 &&
      (await dialog.getByTestId('share-link-hidden').count()) === 0
  );
  check(t('the dialog fits the screen'), await noSidewaysScroll(page));
  await dialog.getByTestId('share-link-new').click();
  await page.waitForFunction(
    (address) => document.querySelector('[data-testid="share-link-address"]')?.value === address,
    addressOf('B')
  );
  check(
    t('«Lag ny lenke» shows the new one in its place'),
    (await dialog.getByTestId('share-link-address').inputValue()) === addressOf('B')
  );
  await dialog.getByTestId('share-link-off').click();
  await dialog.getByTestId('share-link-make').waitFor();
  check(
    t('«Slå av lenka» takes it away'),
    (await dialog.getByTestId('share-link-address').count()) === 0
  );
  await close();

  // ---- an old link, which can't be shown again
  await open('Ferjetider');
  await dialog.getByTestId('share-link-hidden').waitFor();
  check(
    t("an old link is on, and says it can't be shown again"),
    (await dialog.getByTestId('share-link-on').innerText()).startsWith('Laget') &&
      (await dialog.getByTestId('share-link-hidden').innerText()).includes(
        'kan ikke vises igjen'
      ) &&
      (await dialog.getByTestId('share-link-address').count()) === 0
  );
  check(
    t('and offers «Lag ny lenke», saying the old one then stops'),
    (await dialog.getByTestId('share-link-new').count()) === 1 &&
      (await dialog.getByTestId('share-link-hidden').innerText()).includes(
        'Den gamle slutter da å virke'
      )
  );
  check(t("the old link's dialog fits the screen"), await noSidewaysScroll(page));
  await page.waitForTimeout(400);
  await shot(page, `${tag}-share-link-old`);
  await dialog.getByTestId('share-link-new').click();
  await dialog.getByTestId('share-link-address').waitFor();
  check(
    t('made anew, it can be copied'),
    (await dialog.getByTestId('share-link-address').inputValue()) === addressOf('C') &&
      (await dialog.getByTestId('share-link-hidden').count()) === 0
  );
  await close();

  // ---- a host that can't make links now
  canMake = false;
  await open('Ferjetider');
  await dialog.getByTestId('share-link-refused').waitFor();
  check(
    t("a host that can't make links says so, and the link is still on"),
    (await dialog.getByTestId('share-link-refused').innerText()).includes(
      'kan ikke lages akkurat nå'
    ) && (await dialog.getByTestId('share-link-on').count()) === 1
  );
  check(
    t('with no «Lag ny lenke», and «Slå av lenka» still there'),
    (await dialog.getByTestId('share-link-new').count()) === 0 &&
      (await dialog.getByTestId('share-link-off').count()) === 1
  );
  await page.waitForTimeout(400);
  await shot(page, `${tag}-share-link-unavailable`);
  await close();

  check(t('no errors in the console'), errors.length === 0, errors.join(' | '));
  await context.close();
}

async function main() {
  const { chromium } = loadPlaywright();
  const { base, stop } = await serve();
  const browser = await chromium.launch();
  try {
    await scenario(browser, base, DESKTOP, 'desktop');
    await scenario(browser, base, PHONE, 'phone');
    await sharedScenario(browser, base, DESKTOP, 'desktop');
    await sharedScenario(browser, base, PHONE, 'phone');
    await publicScenario(browser, base, DESKTOP, 'desktop');
    await publicScenario(browser, base, PHONE, 'phone');
    await shareScenario(browser, base, DESKTOP, 'desktop');
    await shareScenario(browser, base, PHONE, 'phone');
  } finally {
    await browser.close();
    stop();
  }
  console.log(
    `\n${passed} passed, ${failed} failed${SHOTS ? `; screenshots in ${SHOTS_DIR}` : ''}`
  );
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
