// Start Astro first. Set PLAYWRIGHT_MODULE to an installed Playwright outside this repo if needed.
// node scripts/test-mobile-stats-mode-drawers.mjs http://127.0.0.1:4398
// Optionally set CHROMIUM_EXECUTABLE. Trusted touch and keyboard via Chromium, not iPhone hardware.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
const base = process.argv[2] || process.env.BASE_URL || 'http://localhost:4321';
const route = mode => new URL('/maths/stats-lab/#' + mode, base).href;
const mainSelector = 'main.st-two:not([hidden])';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function open(mode, { width = 390, height = 844, mobile = true, layout = 'next' } = {}) {
  const viewport = { width, height };
  const context = await browser.newContext({
    ...(mobile ? devices['iPhone 13'] : {}),
    viewport, screen: viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  await context.addInitScript(value => localStorage.setItem('arsenal-layout', JSON.stringify(value)), layout);
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(route(mode), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  await page.getByRole('heading', { name: 'Stats Lab', exact: true }).waitFor();
  return { context, page, errors };
}

function lab(page) {
  const main = page.locator(mainSelector);
  const stage = main.locator('.stage');
  const shell = page.locator('.ui-persistent');
  const dock = shell.locator('.ui-persistent-launcher');
  const body = shell.locator('.ui-persistent-body');
  const notch = shell.locator('.ui-notch');
  const settled = async expanded => {
    await page.waitForFunction(({ expanded }) => {
      const shell = document.querySelector('.ui-persistent');
      if (!shell || shell.hasAttribute('data-moving')) return false;
      const h = shell.getBoundingClientRect().height;
      return expanded === true ? h >= innerHeight * .8 : expanded === false ? h > innerHeight * .42 && h < innerHeight * .61 : h <= 54;
    }, { expanded }, { timeout: 7000 });
  };
  return { main, stage, shell, dock, body, notch, settled };
}

async function backdropFree(page, ui, plot) {
  await ui.dock.waitFor();
  assert.equal(await page.locator('.app-deck-bar').count(), 0);
  assert.equal(await page.locator('main[data-app-workspace-manual]').count(), 1);
  const node = await plot.elementHandle();
  const before = await plot.boundingBox();
  assert(before?.width > 0 && before.height > 0);
  const closed = await ui.shell.boundingBox();
  await ui.dock.tap();
  await ui.settled(false);
  const compact = await ui.shell.boundingBox();
  assert.deepEqual(await plot.boundingBox(), before, 'the stage diagram stays in the same place');
  assert.ok(await plot.evaluate((el, original) => el === original, node), 'the stage diagram is not remounted');
  assert.ok(Math.abs(compact.y + compact.height - closed.y - closed.height) <= 1, 'drawer stays anchored at the pill');
  assert.equal(await ui.body.evaluate(el => getComputedStyle(el).scrollbarWidth), 'none');
  return { before, node, compact };
}

async function swipe(page, locator, end) {
  const context = page.context();
  const cdp = await context.newCDPSession(page);
  try {
    const r = await locator.boundingBox();
    const start = { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    const finish = end(start);
    assert.ok(start.x > 0 && start.y > 0);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let i = 1; i <= 9; i++) {
      const x = Math.round(start.x + (finish.x - start.x) * i / 9);
      const y = Math.round(start.y + (finish.y - start.y) * i / 9);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      await pause(22);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await cdp.detach(); }
}

async function changeMode(page, name, hash) {
  await page.locator('.app-mode-pill').tap();
  const dialog = page.getByRole('dialog', { name: 'Switch Stats Lab mode' });
  // Stats has seven choices; the native half-height mode sheet may hide its last rows.
  await dialog.locator('button.ui-notch').press('End');
  await dialog.getByRole('button', { name, exact: true }).tap();
  await page.waitForURL('**/#' + hash);
  await dialog.waitFor({ state: 'hidden' });
}

async function clt(options) {
  const { context, page, errors } = await open('clt', options);
  try {
    const ui = lab(page);
    const plot = ui.stage.getByRole('img', { name: 'Distribution of sample means X-bar' });
    const metrics = await backdropFree(page, ui, plot);
    const size = ui.body.getByRole('button', { name: 'n = 30', exact: true });
    await size.tap();
    assert.equal(await size.getAttribute('aria-pressed'), 'true');
    assert.match(await plot.locator('text.ax-lab').textContent(), /n = 30/);
    const conf = ui.body.getByRole('group', { name: 'Confidence level' });
    await conf.getByRole('button', { name: '99%', exact: true }).tap();
    assert.match(await ui.body.getByText(/z_crit/).textContent(), /99%/);
    await ui.body.getByLabel('Show live confidence-interval strip', { exact: true }).tap();
    assert.equal(await ui.stage.getByRole('img', { name: 'Confidence intervals coverage' }).count(), 0);
    await swipe(page, ui.notch, ({ x }) => ({ x, y: 24 }));
    await ui.settled(true);
    const full = await ui.shell.boundingBox();
    assert.ok(full.height > metrics.compact.height + 40);
    await ui.notch.focus();
    await page.keyboard.press('Escape');
    await ui.settled(null);
    const chartLine = plot.locator('text.ax-lab');
    const count = s => Number(/K = (\d+)/.exec(s)?.[1]);
    const before = count(await chartLine.textContent());
    await ui.stage.getByRole('button', { name: '+1 sample', exact: true }).tap();
    assert.equal(count(await chartLine.textContent()), before + 1);
    assert.equal(await ui.stage.getByRole('heading', { name: /Unbiased Estimators/ }).count(), 1);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
    await ui.dock.tap();
    await ui.settled(true);
    assert.equal((await ui.shell.boundingBox()).height, full.height, 'CLT remembers its own full height after reload');
    await ui.notch.press('Home');
    await ui.settled(false);
    await changeMode(page, 'Probability', 'prob');
    await ui.dock.waitFor();
    assert.equal(await ui.dock.getAttribute('aria-expanded'), 'false', 'new mode starts with its own drawer closed');
    assert.equal(await page.locator('.ui-persistent').count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS CLT controls/estimator, sampling, real drag, memory and native mode switch', options);
  } finally { await context.close(); }
}

async function probability(options) {
  const { context, page, errors } = await open('prob', options);
  try {
    const ui = lab(page);
    const plot = ui.stage.locator('svg.st-svg');
    await backdropFree(page, ui, plot);
    await ui.body.getByRole('button', { name: 'Make mutually exclusive' }).tap();
    assert.match(await ui.stage.getByText(/Mutually exclusive \(P/).textContent(), /Mutually exclusive/);
    await ui.dock.tap();
    await ui.settled(null);
    await ui.stage.getByRole('group', { name: 'Probability diagram' }).getByRole('button', { name: /Tree/ }).tap();
    await ui.stage.getByRole('heading', { name: /Bayes.*Theorem Working/ }).waitFor();
    await ui.dock.tap();
    await ui.settled(false);
    const event = ui.body.getByRole('textbox', { name: 'Event A', exact: true });
    assert.equal(await event.evaluate(el => getComputedStyle(el).fontSize), '16px');
    await event.tap();
    assert.equal(await event.evaluate(el => el === document.activeElement), true);
    await ui.settled(true);
    await page.keyboard.press('End');
    await page.keyboard.insertText(' test');
    await ui.stage.getByText(/A = .* test, B =/).waitFor();
    await page.keyboard.press('Escape');
    await ui.settled(null);
    assert.equal(await ui.dock.evaluate(el => el === document.activeElement), true);
    const leaf = ui.stage.getByRole('button', { name: 'Select tree leaf nAnB', exact: true });
    const shape = leaf.locator('circle');
    const old = await shape.getAttribute('fill');
    await shape.tap();
    assert.notEqual(await shape.getAttribute('fill'), old, 'native SVG leaf selection still updates');
    assert.deepEqual(errors, []);
    console.log('PASS Probability live result, native text focus/keyboard and interactive tree', options);
  } finally { await context.close(); }
}

async function dataLab(options) {
  const { context, page, errors } = await open('data', options);
  try {
    const ui = lab(page);
    const plot = ui.stage.getByRole('img', { name: 'Box plot comparison' });
    await backdropFree(page, ui, plot);
    const quartiles = ui.stage.getByText('Q₁ · Q₂ (Med) · Q₃', { exact: true }).locator('..').locator('dd');
    const original = await quartiles.textContent();
    const editor = ui.body.locator('textarea').first();
    const update = ui.body.getByRole('button', { name: 'Update Class A', exact: true });
    assert.equal(await editor.evaluate(el => getComputedStyle(el).fontSize), '16px');
    await editor.tap();
    assert.equal(await editor.evaluate(el => el === document.activeElement), true);
    await ui.settled(true);
    await editor.fill('1, 2');
    await update.tap();
    await ui.body.getByText('Enter at least 4 numbers.', { exact: true }).waitFor();
    assert.equal(await quartiles.textContent(), original);
    await editor.tap();
    await ui.settled(true);
    await editor.fill('1, 2, 3, 6, 10');
    await update.tap();
    await ui.body.getByText('Class A values (n = 5)', { exact: true }).waitFor();
    assert.equal((await quartiles.textContent()).trim().split(' · ')[1], '3');
    assert.equal(await ui.stage.getByRole('heading', { name: 'Summary Measures (Class A)' }).count(), 1);
    const shift = ui.body.getByRole('spinbutton', { name: 'Shift a', exact: true });
    await shift.tap();
    await shift.fill('2');
    const coded = ui.body.getByText('ȳ = (x̄ − a)/b', { exact: true }).locator('..').locator('dd');
    assert.equal(Number((await coded.textContent()).trim()), 0.48);
    await page.keyboard.press('Escape');
    await ui.settled(null);
    assert.equal(await ui.dock.evaluate(el => el === document.activeElement), true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
    await ui.dock.tap();
    assert.equal(await ui.body.locator('textarea').first().inputValue(), '1, 2, 3, 6, 10');
    assert.deepEqual(errors, []);
    console.log('PASS Data native text/apply validation and persistence, real box plot and coded readout', options);
  } finally { await context.close(); }
}

async function correlation(options) {
  const { context, page, errors } = await open('corr', options);
  try {
    const ui = lab(page);
    const plot = ui.stage.getByRole('application', { name: 'Interactive scatter plot' });
    const point = plot.locator('circle.pt').first();
    await point.scrollIntoViewIfNeeded();
    const value = await point.getAttribute('aria-label');
    await swipe(page, point, ({ x, y }) => ({ x: x + 26, y: y - 15 }));
    assert.notEqual(await point.getAttribute('aria-label'), value, 'trusted drag changes the scatter data');
    const count = await plot.locator('circle.pt').count();
    const sxx = ui.stage.getByText('S_xx = Σx² − (Σx)²/n', { exact: true });
    await sxx.waitFor();
    await backdropFree(page, ui, plot);
    assert.equal(await sxx.count(), 1, 'formula-book summary remains inline and is not duplicated');
    const predict = ui.body.getByRole('spinbutton', { name: /Predict y at x/ });
    await predict.tap();
    await ui.settled(true);
    const valueOut = ui.body.getByText('Predicted ŷ', { exact: true }).locator('..').locator('dd');
    const oldPrediction = await valueOut.textContent();
    await predict.fill('50');
    assert.notEqual(await valueOut.textContent(), oldPrediction);
    await ui.body.getByRole('tab', { name: 'Spearman', exact: true }).tap();
    const table = ui.body.getByRole('table');
    assert.equal(await table.locator('tbody tr').count(), count);
    await ui.body.getByRole('tab', { name: 'S3 Test', exact: true }).tap();
    await ui.body.getByText('Observed', { exact: true }).waitFor();
    await ui.body.getByRole('tab', { name: 'Spearman', exact: true }).tap();
    assert.equal(await table.locator('tbody tr').count(), count);
    await ui.dock.tap();
    await ui.settled(null);
    await ui.dock.tap();
    assert.equal(await table.locator('tbody tr').count(), count, 'existing analysis subtab survives close and reopen');
    assert.deepEqual(errors, []);
    console.log('PASS Correlation trusted scatter drag, native predictive input and original attached analysis table', options);
  } finally { await context.close(); }
}

async function scope(modes) {
  for (const mode of modes) for (const options of [{ layout: 'classic' }, { mobile: false, width: 1280, height: 860 }]) {
    const { context, page } = await open(mode, options);
    try {
      await page.locator(mainSelector).waitFor();
      assert.equal(await page.locator('.ui-persistent-launcher').count(), 0);
      assert.equal(await page.locator(mainSelector + ' > aside.side').count(), 1);
      if (options.layout === 'classic') {
        await page.getByRole('tab', { name: 'Controls', exact: true }).tap();
        assert.equal(await page.locator(mainSelector + ' > aside.side').isVisible(), true);
      }
      console.log('PASS unchanged Stats scope', mode, options);
    } finally { await context.close(); }
  }
  const { context, page } = await open('practice');
  try {
    await page.locator('.st-practice').waitFor();
    assert.equal(await page.locator('.ui-persistent-launcher').count(), 0);
    assert.equal(await page.locator('main[data-app-workspace-manual]').count(), 0);
  } finally { await context.close(); }
}

try {
  const pair = process.env.STATS_DRAWER_PAIR || 'both';
  assert.ok(['both', 'sampling', 'data'].includes(pair));
  for (const options of [{ width: 390, height: 844 }, { width: 667, height: 375 }]) {
    if (pair !== 'data') {
      await clt(options);
      await probability(options);
    }
    if (pair !== 'sampling') {
      await dataLab(options);
      await correlation(options);
    }
  }
  await scope(pair === 'sampling' ? ['clt', 'prob'] : pair === 'data' ? ['data', 'corr'] : ['clt', 'prob', 'data', 'corr']);
} finally { await browser.close(); }
