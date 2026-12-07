/*
 * Browser checks of the demo: the song editor, the reader and play mode, in
 * Chromium through Playwright. A local script, not part of CI.
 *
 *   pnpm --filter @eventuras/scribo-chords build:site
 *   pnpm --filter @eventuras/scribo-chords e2e
 *
 * It serves the built demo itself. Set BASE to check a server that is already
 * running, such as `pnpm dev`. Playwright is not a dependency of the package:
 * it is taken from wherever Node finds it (set NODE_PATH if need be).
 */
const { spawn } = require('node:child_process');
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

const PORT = 4179;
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

(async () => {
  const { chromium } = loadPlaywright();
  const served = process.env.BASE ? { base: process.env.BASE, stop: () => {} } : await serve();
  const BASE = served.base;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('dialog', (dialog) => dialog.accept());

  const EDITOR = '.demo-editor';
  const chips = () => page.locator(`${EDITOR} .scribo-chords-chip`).count();
  const firstChip = () => page.locator(`${EDITOR} .scribo-chords-chip`).first().textContent();
  const lines = () => page.locator(`${EDITOR} .scribo-chords-line`);
  // A line as ChordPro: text as it is, a chord in brackets.
  const lineText = (index) =>
    lines()
      .nth(index)
      .evaluate((element) =>
        [...element.childNodes]
          .map((node) =>
            node.nodeType === 1 && node.classList.contains('scribo-chords-chord')
              ? `[${node.textContent}]`
              : node.textContent
          )
          .join('')
      );
  const stored = async () => ({
    json: await page.locator('[data-testid=stored-json]').textContent(),
    revision: await page.locator('[data-testid=stored]').getAttribute('data-revision'),
    hash: await page.locator('[data-testid=stored]').getAttribute('data-hash'),
  });
  const storedSong = async () => JSON.parse((await stored()).json).root.children[0];
  const shownKey = () => page.locator('[data-testid=shown-key]').innerText();
  const button = (name) => page.getByRole('button', { name, exact: true });
  const radio = (name) => page.getByRole('radio', { name, exact: true });
  const settle = () => page.waitForTimeout(150);

  /* ---------- the song editor */
  await page.goto(BASE);
  await page.waitForSelector(`${EDITOR} .scribo-chords-line`);
  const start = await chips();
  check('song: the sample loads with chord chips', start === 29, `chips=${start}`);
  const root = await storedSong();
  check(
    'song: the document is one song node holding its title and key',
    root.type === 'song' && root.title === 'Ferga går klokka åtte' && root.meta.key === 'G'
  );
  check(
    'toolbar: the core toolbar has the chord and section items, and no item to insert a song',
    (await page.locator('.scribo-toolbar [data-item-id=chord], .scribo-toolbar button').count()) >
      3 &&
      (await page.locator('.scribo-toolbar button', { hasText: /^Chord$/ }).count()) === 1 &&
      (await page.locator('.scribo-toolbar button', { hasText: /^Song$/ }).count()) === 0
  );

  await lines()
    .nth(0)
    .click({ position: { x: 700, y: 30 } });
  await page.keyboard.press('End');
  await page.keyboard.type(' og [Am]ny [Hm7]tekst [hei]');
  check(
    'song: typing [Am] and [Hm7] makes chords, [hei] stays text',
    (await chips()) === start + 2 && /\[hei\]/.test(await lineText(0)),
    await lineText(0)
  );
  const typed = (await storedSong()).children[1].children.filter((node) => node.type === 'chord');
  check(
    'song: Hm7 typed in the default notation is stored as Bm7',
    typed.at(-1).symbol === 'Bm7' && typed.at(-2).symbol === 'Am'
  );

  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Backspace');
  check(
    'caret: ArrowRight passes a chord in one key and Backspace then removes it whole',
    (await chips()) === start + 1 && !/^\[G\]/.test(await lineText(0)),
    await lineText(0)
  );
  await page.keyboard.press('Control+z');
  check('undo brings the chord back', (await chips()) === start + 2);
  await page.keyboard.press('Home');
  await page.keyboard.press('Delete');
  check('caret: Delete just before a chord removes it whole', (await chips()) === start + 1);
  await page.keyboard.press('Control+z');

  await page.locator(`${EDITOR} .scribo-chords-chip`).first().click();
  await page.keyboard.type('Dm');
  await page.keyboard.press('Enter');
  check('clicking a chord edits its symbol', (await firstChip()) === 'Dm');
  await page.keyboard.press('Control+z');
  check('undo brings the old symbol back', (await firstChip()) === 'G');

  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('ny [Em]linje');
  check('Enter makes a new song line', (await lines().count()) === 9);

  /* ---------- palette and section buttons */
  const palette = page.locator('.scribo-chords-palette-chord');
  check(
    'palette: shows the seven chords of the key',
    (await palette.count()) === 7 && (await palette.first().innerText()).startsWith('G')
  );
  const beforePalette = await chips();
  await palette.nth(3).click();
  check(
    'palette: a click inserts the chord at the caret, which stays in the editor',
    (await chips()) === beforePalette + 1 && /\[C\]$/.test(await lineText(1)),
    await lineText(1)
  );
  await page.keyboard.type('mer');
  check('palette: typing goes on after the inserted chord', /\[C\]mer$/.test(await lineText(1)));
  const sectionsBefore = await page.locator(`${EDITOR} .scribo-chords-section`).count();
  await button('+ Verse').click();
  await page.keyboard.type('ny del');
  const sectionTexts = await page.locator(`${EDITOR} .scribo-chords-section`).allInnerTexts();
  check(
    'sections: «+ Verse» adds a numbered heading and puts the caret on the line under it',
    sectionTexts.length === sectionsBefore + 1 &&
      sectionTexts.some((text) => /^vers(e)? 3$/i.test(text.trim())) &&
      (await lines().count()) === 10,
    JSON.stringify(sectionTexts)
  );
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');

  /* ---------- view settings */
  await settle();
  const saved = await stored();
  await button('Transpose up').click();
  await button('Transpose up').click();
  await page.getByRole('combobox', { name: 'Capo' }).selectOption('2');
  await radio('B / Bb').click();
  await radio('H / B').click();
  await settle();
  const after = await stored();
  check(
    'view: transpose, capo and notation leave the stored JSON byte-identical',
    saved.json === after.json && saved.revision === after.revision,
    `revision ${saved.revision} and ${after.revision}`
  );
  check('view: the shown key follows transpose − capo (G +2 −2 = G)', /G$/.test(await shownKey()));
  await button('Transpose up').click();
  check(
    'view: transpose 3 with capo 2 is +1 and spells in flats (G to Ab)',
    /Ab$/.test(await shownKey()),
    await shownKey()
  );
  check(
    'view: the chips changed, not the document',
    (await firstChip()) === 'Ab',
    await firstChip()
  );
  check('view: the palette follows the view', (await palette.first().innerText()).startsWith('Ab'));

  // A chord typed under a transposed view is read as it is shown and stored un-shifted.
  await lines()
    .nth(1)
    .click({ position: { x: 700, y: 30 } });
  await page.keyboard.press('End');
  await page.keyboard.type(' [Ab]');
  const underView = (await storedSong()).children[2].children.filter((n) => n.type === 'chord');
  check(
    'view: [Ab] typed while the song is shown one semitone up is stored as G',
    underView.at(-1).symbol === 'G',
    underView.at(-1).symbol
  );
  await page.keyboard.press('Control+z');
  await button('Transpose down').click();
  await button('Transpose down').click();
  await button('Transpose down').click();
  await page.getByRole('combobox', { name: 'Capo' }).selectOption('0');
  await radio('H / Bb').click();

  /* ---------- the reader */
  await page.getByRole('tab', { name: 'Read' }).click();
  const readerChords = await page
    .locator('.demo-sheet > .scribo-chords-reader .scribo-chords-reader-chord')
    .allTextContents();
  check(
    'reader: draws the song from the model, with the editor out of sight',
    readerChords.filter(Boolean).length +
      (await page
        .locator(
          '.demo-sheet > .scribo-chords-reader-annotation, .demo-sheet > .scribo-chords-reader .scribo-chords-reader-annotation'
        )
        .count()) ===
      (await chips()) && !(await page.locator(EDITOR).isVisible())
  );
  await button('Transpose up').click();
  const readerFirst = await page
    .locator('.demo-sheet > .scribo-chords-reader .scribo-chords-reader-chord')
    .first()
    .textContent();
  check('reader: follows the same view settings', readerFirst === 'Ab', readerFirst);
  await button('Transpose down').click();
  await page.getByRole('tab', { name: 'Edit' }).click();

  /* ---------- ChordPro */
  await button('ChordPro').click();
  await button('Reset').click();
  await settle();
  const hashBefore = (await stored()).hash;
  await button('Get ChordPro from the song').click();
  const textarea = page.locator('.demo-panel textarea');
  const chordPro = await textarea.inputValue();
  check(
    'chordpro: the export looks like ChordPro',
    /^\{title: Ferga går klokka åtte\}/.test(chordPro) &&
      /\{start_of_chorus: Refreng\}/.test(chordPro) &&
      /\[G\]Ferga går klokka \[D\]åtte/.test(chordPro)
  );
  await textarea.fill(`${chordPro}\n`);
  await button('Import (replaces the song)').click();
  await settle();
  const hashAfter = (await stored()).hash;
  check(
    'chordpro: the export re-imports to the same JSON',
    hashBefore === hashAfter,
    `${hashBefore} ${hashAfter}`
  );

  await textarea.fill(
    '{title: Kaiavisa}\n{key: Hm}\n{start_of_verse: Vers 1}\n[Hm]Regn på [E]kaia, [F#7]blått i [Hm]sjøen\n{end_of_verse}\n'
  );
  await button('Import (replaces the song)').click();
  await settle();
  check(
    'chordpro: a pasted song with H is read as nordic and stored as B',
    (await firstChip()) === 'Hm' &&
      (await storedSong()).meta.key === 'Bm' &&
      (await page.getByRole('textbox', { name: 'Song title' }).inputValue()) === 'Kaiavisa'
  );
  await radio('B / Bb').click();
  check('chordpro: the notation choice shows English names (Bm)', (await firstChip()) === 'Bm');
  await radio('H / Bb').click();

  await textarea.fill('G        D\nKaffen er klar\nEm     C\nFerga går');
  await button('Import (replaces the song)').click();
  await settle();
  check(
    'import: chords written above the lyrics are paired with them by column',
    (await lineText(0)) === '[G]Kaffen er[D] klar' && (await lineText(1)) === '[Em]Ferga g[C]år',
    await lineText(0)
  );

  /* ---------- brackets that are text */
  await textarea.fill('{key: C}\nSing \\[Am\\] here\nEnd \\[Am\\]\n');
  await button('Import (replaces the song)').click();
  await settle();
  check(
    'literal: escaped brackets load as text, not as chords',
    (await chips()) === 0 && (await lineText(0)) === 'Sing [Am] here',
    await lineText(0)
  );
  await lines().nth(0).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' now');
  await settle();
  check('literal: they stay text when the line is typed in', (await chips()) === 0);
  await page.keyboard.type(' [G]');
  // The caret at the end of the second line stands in the literal text.
  await lines().nth(1).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' [F]x');
  await settle();
  check(
    'literal: a chord typed in the line, or right after the brackets, is a chord',
    (await lineText(0)) === 'Sing [Am] here now [G]' && (await lineText(1)) === 'End [Am] [F]x',
    `${await lineText(0)} | ${await lineText(1)}`
  );
  await button('Get ChordPro from the song').click();
  const escaped = await textarea.inputValue();
  check(
    'literal: the export writes them with backslashes again',
    escaped.includes('Sing \\[Am\\] here now [G]') && escaped.includes('End \\[Am\\] [F]x'),
    escaped
  );

  /* ---------- chords with no text between them */
  await textarea.fill('{key: C}\n[C][G]\n[Fmaj7][Dm7]slutt\n[Am]x[E7]y\n');
  await button('Import (replaces the song)').click();
  await settle();
  const chipBoxes = await page.locator(`${EDITOR} .scribo-chords-chip`).evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return { text: element.textContent, left: box.left, right: box.right, top: box.top };
    })
  );
  const [c, g, fmaj7, dm7] = chipBoxes;
  check(
    'layout: chords with no text between them stand beside each other, on the chord row',
    c.right <= g.left + 0.5 &&
      fmaj7.right <= dm7.left + 0.5 &&
      Math.abs(c.top - g.top) < 1 &&
      Math.abs(fmaj7.top - dm7.top) < 1,
    JSON.stringify(
      chipBoxes.slice(0, 4).map((box) => [box.text, Math.round(box.left), Math.round(box.right)])
    )
  );
  const lineBox = await lines().nth(1).boundingBox();
  const slutt = await lines().nth(1).locator('span[data-lexical-text]').boundingBox();
  check(
    'layout: the chord row is at the same height with and without text between the chords',
    Math.abs(fmaj7.top - chipBoxes[4].top - (lineBox.y - (await lines().nth(2).boundingBox()).y)) <
      1 && slutt.x >= dm7.left - 0.5
  );
  // Each chord is its own target: the middle of the first is not under the second.
  await page.mouse.click((c.left + c.right) / 2, c.top + 6);
  await page.keyboard.type('F');
  await page.keyboard.press('Enter');
  await page.mouse.click((g.left + g.right) / 2, g.top + 6);
  await page.keyboard.type('Em');
  await page.keyboard.press('Enter');
  check(
    'layout: each of two touching chords can be clicked and edited',
    (await lineText(0)) === '[F][Em]',
    await lineText(0)
  );

  /* ---------- the title and the key are part of the stored song */
  await button('Reset').click();
  await settle();
  await page.getByRole('textbox', { name: 'Song title' }).fill('Ny tittel');
  await page.getByRole('textbox', { name: 'Key' }).fill('D');
  await settle();
  const renamed = await storedSong();
  check(
    'meta: the title and the key are stored on the song node',
    renamed.title === 'Ny tittel' && renamed.meta.key === 'D' && /D$/.test(await shownKey())
  );
  await button('Reset').click();

  /* ---------- a song pasted into the editor */
  await settle();
  // A paste as the browser sends it, at the caret in the editor.
  const paste = async (text) => {
    await page.evaluate((plain) => {
      const data = new DataTransfer();
      data.setData('text/plain', plain);
      const event = new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      });
      document.activeElement.dispatchEvent(event);
    }, text);
    await settle();
  };
  const sections = () => page.locator(`${EDITOR} .scribo-chords-section`).count();
  const before = {
    sections: await sections(),
    lines: await lines().count(),
    chips: await chips(),
    song: await storedSong(),
  };
  // The caret at the very end of the song, after its last heading; a click
  // on a section heading, which holds no chords to open.
  const toEnd = async () => {
    await page.locator(`${EDITOR} .scribo-chords-section`).first().click();
    await page.keyboard.press('ControlOrMeta+End');
    // Lexical reads the caret from the browser's selectionchange, which comes later.
    await settle();
  };
  await toEnd();
  await paste(
    '{title: Night ferry}\n{key: D}\n{start_of_chorus: Chorus}\n[D]Out past the [A]breakwater\n{end_of_chorus}\n'
  );
  const pasted = await storedSong();
  check(
    'paste: ChordPro goes in at the caret as a section and a line with chords',
    (await sections()) === before.sections + 1 &&
      (await lines().count()) === before.lines + 1 &&
      (await chips()) === before.chips + 2 &&
      (await lineText((await lines().count()) - 1)) === '[D]Out past the [A]breakwater',
    await lineText((await lines().count()) - 1)
  );
  check(
    'paste: the song keeps its own title and key',
    pasted.title === before.song.title && pasted.meta.key === before.song.meta.key,
    `${pasted.title} ${pasted.meta.key}`
  );
  await page.keyboard.press('ControlOrMeta+Z');
  await settle();
  check(
    'paste: one undo takes the whole paste away',
    (await sections()) === before.sections &&
      (await lines().count()) === before.lines &&
      (await chips()) === before.chips
  );
  await toEnd();
  await paste('[Verse 9]\nEm    C\nGulls above the harbour');
  check(
    'paste: chords over lyrics are paired by column, under their label',
    (await sections()) === before.sections + 1 &&
      (await lineText((await lines().count()) - 1)) === '[Em]Gulls [C]above the harbour',
    await lineText((await lines().count()) - 1)
  );
  const linesNow = await lines().count();
  await paste('The ferry leaves at seven.\nBring a coat.');
  check(
    'paste: prose is pasted as text',
    (await sections()) === before.sections + 1 && (await lines().count()) === linesNow + 1
  );
  await button('Reset').click();

  /* ---------- play mode, at the width of a phone */
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  const play = await phone.newPage();
  play.on('pageerror', (error) => errors.push(error.message));
  play.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await play.goto(`${BASE}/?play`);
  await play.waitForSelector('.scribo-chords-play-scroll');
  const scroller = play.locator('.scribo-chords-play-scroll');
  const top = () => scroller.evaluate((element) => element.scrollTop);
  const fits = await play.evaluate(() => {
    const element = document.querySelector('.scribo-chords-play-scroll');
    return (
      document.documentElement.scrollWidth <= innerWidth &&
      element.scrollWidth <= element.clientWidth
    );
  });
  check('play: no horizontal scroll at 390 px', fits);
  const wrapped = await play.evaluate(() =>
    [...document.querySelectorAll('.scribo-chords-play .scribo-chords-reader-line')].some(
      (line) =>
        line.getBoundingClientRect().height >
        2.6 * Number.parseFloat(getComputedStyle(line).fontSize) * 1.45
    )
  );
  check('play: long lines wrap with their chords', wrapped);
  const top0 = await top();
  await play.getByRole('button', { name: 'Start', exact: true }).click();
  await play.waitForTimeout(1500);
  const top1 = await top();
  check('play: autoscroll moves the text', top1 > top0 + 10, `${top0} to ${top1}`);
  await play.keyboard.press('Space');
  const top2 = await top();
  await play.waitForTimeout(500);
  const top3 = await top();
  check('play: space stops it', Math.abs(top3 - top2) < 2);
  await play.keyboard.press('Space');
  await play.waitForTimeout(400);
  const top4 = await top();
  check('play: space starts it again', top4 > top3);
  await play.keyboard.press('Space');
  await scroller.tap();
  await play.waitForTimeout(400);
  check('play: a tap on the text starts it too', (await top()) > top4);
  await scroller.tap();
  await play.getByRole('button', { name: 'Transpose up', exact: true }).click();
  check(
    'play: transpose + changes the chords',
    (await play
      .locator('.scribo-chords-play .scribo-chords-reader-chord')
      .first()
      .textContent()) === 'Ab'
  );
  const sizeBefore = await scroller.evaluate((element) => getComputedStyle(element).fontSize);
  await play.getByRole('button', { name: 'Larger text', exact: true }).click();
  const sizeAfter = await scroller.evaluate((element) => getComputedStyle(element).fontSize);
  check('play: the text size can be set', sizeAfter === '24px' && sizeBefore === '22px');
  await play.getByRole('button', { name: 'Back', exact: true }).click();
  check(
    'play: Back returns to the editor, which kept the song',
    (await play.locator('.scribo-chords-play').count()) === 0 &&
      (await play.locator(`${EDITOR} .scribo-chords-chip`).count()) === 29
  );
  await phone.close();

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  served.stop();
  console.log(
    failed ? `\n${failed} failed, ${passed} passed` : `\nall ${passed} browser checks passed`
  );
  process.exit(failed ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
