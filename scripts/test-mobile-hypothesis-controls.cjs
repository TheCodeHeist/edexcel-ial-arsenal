// Run against a local dev or compiled server. Install Playwright separately:
// test_deps="$(mktemp -d)"
// npm install --prefix "$test_deps" playwright && "$test_deps/node_modules/.bin/playwright" install chromium
// NODE_PATH="$test_deps/node_modules" node scripts/test-mobile-hypothesis-controls.cjs http://localhost:4321
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = process.argv[2] || process.env.BASE_URL || 'http://localhost:4321';
const layouts = [
  ['next', 390, 844, true, true],
  ['next', 667, 375, true, true],
  ['classic', 390, 844, true, false],
  ['next', 820, 1180, true, false],
  ['next', 1280, 900, false, false],
];
const pause = (page) => page.waitForTimeout(350);
const group = (parent, name) => parent.getByRole('group', { name, exact: true });
const choice = (parent, name, option) => group(parent, name).getByRole('button', { name: option });
const hideDevToolbar = (page) => page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });

async function stepNumber(control) {
  const before = await control.inputValue();
  const max = await control.getAttribute('max');
  await control.press(max && Number(before) >= Number(max) ? 'ArrowDown' : 'ArrowUp');
  assert.notEqual(await control.inputValue(), before, 'numeric parameter did not update');
}

async function check(browser, [layout, width, height, touch, native]) {
  const page = await browser.newPage({
    ...(touch ? devices['iPhone 13'] : {}),
    viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(12000);
  try {
    await page.addInitScript((selection) => {
      localStorage.setItem('arsenal-layout', JSON.stringify(selection));
      localStorage.setItem('arsenal-motion', '"reduced"');
    }, layout);
    await page.goto(new URL('/maths/stats-lab/#tests', base).href, { waitUntil: 'domcontentloaded' });
    await hideDevToolbar(page);
    const main = page.locator('main.st-two:not([hidden])');
    const stage = main.locator('.stage');
    const launcher = page.locator('.ui-persistent-launcher');
    const shell = page.locator('.ui-persistent');
    const panel = shell.locator('.ui-persistent-body');
    const notch = shell.getByRole('button', { name: /Make this panel taller or shorter/ });
    const plot = stage.getByRole('img', { name: 'Hypothesis test critical region' });
    const verdict = stage.locator('.st-verdict');
    const measuredHeight = async () => (await shell.boundingBox()).height;
    await plot.waitFor();
    if (!native) {
      assert(await group(stage, 'Test type').isVisible(), 'legacy Test type moved off stage');
      const aside = main.locator('aside.side');
      if (!await aside.isVisible()) await page.locator('.app-deck-tab:visible').nth(1).click();
      await aside.waitFor();
      assert.equal(await launcher.count(), 0);
      console.log(`PASS ${layout} ${width}: legacy Test Setup and stage selector`);
      return;
    }

    await launcher.waitFor();
    assert.equal(await page.locator('.app-deck-tab:visible').count(), 0);
    assert.equal(await group(stage, 'Test type').count(), 0);
    const top = (await stage.boundingBox()).y;
    await launcher.click();
    await notch.waitFor();
    await pause(page);
    assert.equal((await stage.boundingBox()).y, top, 'opening the drawer moved the stage');
    assert(await plot.isVisible() && await verdict.isVisible());
    const compact = await measuredHeight();
    await notch.press('End');
    await pause(page);
    const expanded = await measuredHeight();
    assert(expanded > compact + 15, 'expected two drawer heights');
    const binomial = choice(panel, 'Test type', /^Binomial$/);
    assert.equal(await binomial.getAttribute('aria-pressed'), 'true');
    const tail = choice(panel, 'Tail', /Two-tailed/);
    await tail.click();
    assert.equal(await tail.getAttribute('aria-pressed'), 'true');
    const alpha = choice(panel, 'Alpha', /^1%$/);
    await alpha.click();
    assert.equal(await alpha.getAttribute('aria-pressed'), 'true');
    await stepNumber(panel.getByRole('spinbutton', { name: /Sample n/ }).first());
    await launcher.click();
    await launcher.click();
    await pause(page);
    assert(Math.abs(await measuredHeight() - expanded) < 4, 'binomial drawer lost its saved height');

    if (width === 390) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await hideDevToolbar(page);
      await launcher.click();
      await pause(page);
      assert(Math.abs(await measuredHeight() - expanded) < 4, 'binomial drawer lost saved height on reload');
      await choice(panel, 'Test type', /^Poisson$/).click();
      await stepNumber(panel.getByRole('spinbutton', { name: /Null mean/ }));
      await choice(panel, 'Test type', /Normal Z/).click();
      await stepNumber(panel.getByRole('spinbutton', { name: /Null μ₀/ }));
      await choice(panel, 'Test type', /χ² Test/).click();
      await choice(panel, 'Chi-squared kind', /Goodness of fit/).click();
      await choice(panel, 'GoF model', /^Custom$/).click();
      await panel.getByRole('textbox', { name: /Observed counts/ }).fill('12, 18, 24');
      await panel.getByRole('button', { name: 'Apply', exact: true }).first().click();
      await panel.getByRole('textbox', { name: /Expected counts/ }).fill('18, 18, 18');
      await panel.getByRole('button', { name: 'Apply', exact: true }).last().click();
      await stage.getByRole('heading', { name: /Goodness-of-Fit Table/ }).waitFor();
      assert(await stage.getByRole('cell', { name: '24', exact: true }).isVisible(), 'observed Apply did not change the stage table');
      assert.equal(await stage.getByRole('cell', { name: '18.00', exact: true }).count(), 3, 'expected Apply did not update all classes');

      // The shared focused-close path must not restore typing height over a closed pill.
      await launcher.click();
      await launcher.click();
      await pause(page);
      assert(Math.abs(await measuredHeight() - compact) < 4, 'GoF did not reopen at its own compact snap');
      const observed = panel.getByRole('textbox', { name: /Observed counts/ });
      await observed.click();
      await page.waitForFunction((height) =>
        document.querySelector('.ui-persistent').getBoundingClientRect().height > height + 15, compact);
      await observed.press('Escape');
      await page.waitForFunction(() => {
        const box = document.querySelector('.ui-persistent');
        return box.querySelector('.ui-persistent-launcher').getAttribute('aria-expanded') === 'false'
          && box.getBoundingClientRect().height <= 55;
      });
      await pause(page);
      assert(await launcher.evaluate((button) => document.activeElement === button), 'Escape did not restore launcher focus');
      assert(await measuredHeight() <= 55, 'focusout restored typing height over the closed pill');
      await launcher.click();
      await pause(page);
      assert(Math.abs(await measuredHeight() - compact) < 4, 'temporary typing expansion was incorrectly saved');
      await notch.press('End');
      await pause(page);
      await choice(panel, 'Chi-squared kind', /^Contingency$/).click();
      await panel.getByRole('button', { name: '3 × 3', exact: true }).click();
      await launcher.click();
      const cells = stage.locator('table.mx input[type="number"]');
      assert.equal(await cells.count(), 9, 'contingency grid did not resize');
      assert.equal(await panel.locator('table.mx input[type="number"]').count(), 0, 'stage inputs moved into the drawer');
      const cell = cells.first();
      await cell.click();
      await cell.fill('37');
      assert.equal(await cell.inputValue(), '37');
      assert(await cell.evaluate((element) => document.activeElement === element), 'inline matrix input did not receive focus');
      await launcher.click();
      await pause(page);
      assert(Math.abs(await measuredHeight() - compact) < 4, 'contingency incorrectly inherited binomial height');
      await cell.focus();
      await cell.press('ArrowUp');
      assert.equal(await cell.inputValue(), '38');
      await pause(page);
      assert(await cell.evaluate((element) => document.activeElement === element && !element.closest('.ui-persistent')));
      assert(Math.abs(await measuredHeight() - compact) < 4, 'outside input focus resized the drawer');
      await launcher.click();
      await page.evaluate(() => { location.hash = 'practice'; });
      await page.locator('main.practice:not([hidden])').waitFor();
      await launcher.waitFor({ state: 'detached' });
    }
    console.log(`PASS ${width}×${height}: stationary plot/working, live controls, ${compact}→${expanded}px`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const layout of layouts) await check(browser, layout);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
