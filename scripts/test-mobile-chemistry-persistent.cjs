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
const cases = [
  { path: 'acid-base-lab', mode: 'titration', css: 'ac-tit', other: 'burette', modeLabel: /Burette/i },
  { path: 'acid-base-lab', mode: 'buffers', css: 'ac-buf', other: 'strength', modeLabel: /Strong & weak/i },
  { path: 'energetics-lab', mode: 'hess', css: 'en-hess', other: 'bonds', modeLabel: /Bond enthalpies/i },
  { path: 'energetics-lab', mode: 'calorimetry', css: 'en-cal', other: 'bonds', modeLabel: /Bond enthalpies/i },
];

async function hideDevToolbar(page) {
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
}

async function stepSlider(slider) {
  const before = await slider.inputValue();
  const max = await slider.getAttribute('max');
  await slider.press(Number(before) >= Number(max) ? 'ArrowLeft' : 'ArrowRight');
  assert.notEqual(await slider.inputValue(), before, 'native slider did not change');
}

async function verifyControls(body, mode) {
  if (mode === 'titration') {
    const indicator = body.getByRole('button', { name: 'Methyl orange', exact: true });
    await indicator.click();
    assert.match(await indicator.getAttribute('class'), /\bon\b/);
    assert(await body.getByText('Red → Yellow', { exact: true }).isVisible());
  } else {
    const slider = { hess: /Left leg/, buffers: /Initial/, calorimetry: /Mass of water/ }[mode];
    const result = { hess: 'Calculated ΔrH', buffers: 'Henderson–Hasselbalch', calorimetry: 'Calculation' }[mode];
    await stepSlider(body.getByRole('slider', { name: slider }).first());
    assert(await body.getByText(result, { exact: true }).first().isVisible());
  }
}

async function checkCase(browser, item, [layout, width, height, touch, useNative]) {
  const page = await browser.newPage({
    ...(touch ? devices['iPhone 13'] : {}),
    viewport: { width, height },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(12000);
  try {
    await page.addInitScript((choice) => {
      localStorage.setItem('arsenal-layout', JSON.stringify(choice));
      localStorage.setItem('arsenal-motion', '"reduced"');
    }, layout);
    await page.goto(new URL(`/chemistry/${item.path}/#${item.mode}`, base).href, { waitUntil: 'domcontentloaded' });
    await hideDevToolbar(page);
    const main = page.locator(`main.${item.css}`);
    const stage = main.locator('.stage');
    const launcher = page.locator('.ui-persistent-launcher');
    await main.waitFor();
    if (!useNative) {
      const aside = main.locator('aside.side');
      await aside.waitFor({ state: 'attached' });
      if (touch && !await aside.isVisible()) await page.locator('.app-deck-tab:visible').nth(1).click();
      await aside.waitFor();
      assert.equal(await launcher.count(), 0);
      console.log(`PASS ${item.mode} ${layout} ${width}: existing Controls preserved`);
      return;
    }

    await launcher.waitFor();
    await page.waitForFunction((selector) =>
      document.querySelector(selector)?.hasAttribute('data-app-workspace-manual'), `main.${item.css}`);
    assert.equal(await page.locator('.app-deck-tab:visible').count(), 0);
    assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
    if (item.mode === 'hess') await stage.getByRole('button', { name: /Edit ΔH₁/ }).click();

    const top = (await stage.boundingBox()).y;
    await launcher.click();
    const sheet = page.locator('.ui-persistent');
    const notch = sheet.getByRole('button', { name: /Make this panel taller or shorter/ });
    const body = sheet.locator('.ui-persistent-body');
    await notch.waitFor();
    await page.waitForTimeout(300);
    assert.equal((await stage.boundingBox()).y, top, 'opening Controls moved the stage');
    if (item.mode === 'calorimetry') assert(await stage.getByRole('img', { name: /Cooling curve/ }).isVisible());
    if (item.mode === 'buffers') assert(await stage.getByRole('button', { name: /Reset spike/ }).isVisible());
    const compact = (await sheet.boundingBox()).height;

    await notch.press('End');
    await page.waitForFunction((height) =>
      document.querySelector('.ui-persistent').getBoundingClientRect().height > height + 15, compact);
    await page.waitForTimeout(350);
    const expanded = (await sheet.boundingBox()).height;
    await verifyControls(body, item.mode);
    await launcher.click();
    await launcher.click();
    await page.waitForTimeout(350);
    assert(Math.abs((await sheet.boundingBox()).height - expanded) < 4, 'reopen lost the saved height');

    if (width === 390) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await hideDevToolbar(page);
      await launcher.click();
      await page.waitForTimeout(350);
      assert(Math.abs((await sheet.boundingBox()).height - expanded) < 4, 'reload lost the saved height');
      await page.locator('.app-mode-pill').click();
      await page.getByRole('button', { name: item.modeLabel }).first().click();
      await page.waitForFunction((mode) => location.hash === '#' + mode, item.other);
      await launcher.waitFor({ state: 'detached' });
      const untouched = item.mode === 'calorimetry'
        ? [['entropy', 'en-ent'], ['bornhaber', 'en-bh'], ['practice', 'en-practice']]
        : [['practice', item.path === 'acid-base-lab' ? 'ac-practice' : 'en-practice']];
      for (const [mode, css] of untouched) {
        await page.evaluate((hash) => { location.hash = hash; }, mode);
        await page.locator(`.layout.${css}:not([hidden])`).waitFor();
        assert.equal(await launcher.count(), 0, `${mode} unexpectedly gained a drawer`);
      }
    }
    console.log(`PASS ${item.mode} ${width}×${height}: ${compact}→${expanded}px, live controls and memory`);
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-webgl'],
  });
  try {
    for (const item of cases) {
      for (const layout of layouts) await checkCase(browser, item, layout);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
