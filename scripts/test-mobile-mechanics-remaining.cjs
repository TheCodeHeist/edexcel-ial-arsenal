// Run with Playwright installed outside the project:
// test_deps="$(mktemp -d)"; npm install --prefix "$test_deps" playwright
// "$test_deps/node_modules/.bin/playwright" install chromium
// NODE_PATH="$test_deps/node_modules" node scripts/test-mobile-mechanics-remaining.cjs http://localhost:4321
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = process.argv[2] || process.env.BASE_URL || 'http://localhost:4321';
const cases = [
  { mode: 'com', heading: /Mass–Moment Table/, input: ['slider', /Test toppling on slope/],
    figure: /2D lamina centre of mass/, sub: [
      { pick: /3D Solids/, input: ['slider', /Base contact radius/], figure: /3D composite solid cross section/ },
    ], back: /2D Laminas/ },
  { mode: 'circle', heading: /Edexcel M3 Working/, input: ['slider', /Bottom speed/],
    transport: /^(Play|Pause)$/, figure: /Particle moving in a vertical circle/, sub: [
      { pick: /Conical/, input: ['slider', /Angular speed/], figure: /Conical pendulum/ },
      { pick: /Banked/, input: ['slider', /Bank angle/], figure: /Banked circular track/ },
    ], back: /Vertical Circle/ },
  { mode: 'elastic', heading: /Hooke’s Law & SHM Equations/, input: ['spinbutton', /Mass m/],
    figure: /Vertical elastic oscillation and displacement trace/, transport: /^(Play|Pause)$/,
    sharedSubmode: { pick: /Elastic Spring/, input: ['slider', /Release extension/] } },
];
const layouts = [
  ['next', 390, 844, true, true],
  ['next', 667, 375, true, true],
  ['classic', 390, 844, true, false],
  ['next', 820, 1180, true, false],
  ['next', 1280, 900, false, false],
];

async function hideDevToolbar(page) {
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
}

async function stepControl(panel, [role, name]) {
  const control = panel.getByRole(role, { name }).first();
  const before = await control.inputValue();
  const max = await control.getAttribute('max');
  const key = max && Number(before) >= Number(max) ? 'ArrowLeft' : 'ArrowRight';
  if (role === 'spinbutton') {
    await control.press(key === 'ArrowRight' ? 'ArrowUp' : 'ArrowDown');
  } else {
    await control.press(key);
  }
  assert.notEqual(await control.inputValue(), before, 'the real parameter did not change');
}

async function check(browser, item, [layout, width, height, touch, native]) {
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
    await page.goto(new URL(`/maths/mechanics-lab/#${item.mode}`, base).href, { waitUntil: 'domcontentloaded' });
    await hideDevToolbar(page);
    const main = page.locator('main.mc-two:not([hidden])');
    const stage = main.locator('.stage');
    const launcher = page.locator('.ui-persistent-launcher');
    await stage.getByRole('heading', { name: item.heading }).waitFor();
    if (!native) {
      const aside = main.locator('aside.side');
      await aside.waitFor({ state: 'attached' });
      if (touch && !await aside.isVisible()) await page.locator('.app-deck-tab:visible').nth(1).click();
      await aside.waitFor();
      assert.equal(await launcher.count(), 0);
      console.log(`PASS ${item.mode} ${layout} ${width}: legacy workspace`);
      return;
    }

    await launcher.waitFor();
    await page.waitForFunction(() => document.querySelector('main.mc-two:not([hidden])')?.hasAttribute('data-app-workspace-manual'));
    assert.equal(await page.locator('.app-deck-tab:visible').count(), 0);
    if (item.transport) assert(await stage.getByRole('button', { name: item.transport }).isVisible());
    assert(await stage.getByRole('img', { name: item.figure }).isVisible());
    if (item.mode === 'circle') await stage.getByRole('button', { name: 'θ = 90°', exact: true }).click();
    if (item.mode === 'elastic') {
      const play = stage.getByRole('button', { name: /^(Play|Pause)$/ });
      const before = await play.textContent();
      await play.click();
      assert.notEqual(await play.textContent(), before, 'Elastic stage transport did not toggle');
      await stage.getByRole('button', { name: 'Restart', exact: true }).click();
      assert(await stage.locator('.mc-ebars').isVisible(), 'Elastic energy stopped being visible');
    }
    const top = (await stage.boundingBox()).y;
    const shell = page.locator('.ui-persistent');
    const panel = shell.locator('.ui-persistent-body');
    const notch = shell.getByRole('button', { name: /Make this panel taller or shorter/ });
    const heightOf = async () => (await shell.boundingBox()).height;
    const pause = () => page.waitForTimeout(350);
    await launcher.click();
    await notch.waitFor();
    await pause();
    assert.equal((await stage.boundingBox()).y, top, 'opening the drawer moved the stage');
    assert(await stage.getByRole('heading', { name: item.heading }).isVisible(), 'working left the stage');

    const compact = await heightOf();
    await notch.press('End');
    await pause();
    const expanded = await heightOf();
    assert(expanded > compact + 15, 'notch did not expand the sheet');
    await stepControl(panel, item.input);
    if (item.mode === 'com') {
      assert(await panel.getByText(/Critical angle/).isVisible(), 'toppling calculation is no longer next to the adjustment');
      assert(await panel.getByText(/^(Topples!|Does not topple)$/).isVisible(), 'toppling feedback missing');
    } else if (item.mode === 'circle') {
      assert.equal(await panel.getByRole('slider', { name: /Inspect angle/ }).inputValue(), '90');
    }
    await launcher.click();
    await launcher.click();
    await pause();
    assert(Math.abs(await heightOf() - expanded) < 4, 'reopen lost expanded height');

    if (width === 390) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await hideDevToolbar(page);
      await launcher.click();
      await pause();
      assert(Math.abs(await heightOf() - expanded) < 4, 'reload lost expanded height');
      if (item.sharedSubmode) {
        await launcher.click();
        await stage.getByRole('button', { name: item.sharedSubmode.pick }).click();
        assert(await stage.getByRole('img', { name: item.figure }).isVisible());
        assert(await stage.getByRole('heading', { name: item.heading }).isVisible());
        await launcher.click();
        await pause();
        assert(Math.abs(await heightOf() - expanded) < 4, 'same Elastic parameters pane lost its height on Spring');
        await stepControl(panel, item.sharedSubmode.input);
      } else {
        for (const sub of item.sub) {
          await launcher.click();
          await stage.getByRole('button', { name: sub.pick }).click();
          assert(await stage.getByRole('img', { name: sub.figure }).isVisible());
          assert(await stage.getByRole('heading', { name: item.heading }).isVisible(), 'working left the stage');
          if (sub.pick.source === 'Banked') assert.equal(await stage.getByRole('button', { name: /^(Play|Pause)$/ }).count(), 0);
          await launcher.click();
          await pause();
          assert(Math.abs(await heightOf() - compact) < 4, 'new submode inherited another submode’s height');
          await notch.press('End');
          await pause();
          await stepControl(panel, sub.input);
          await notch.press('Home');
          await pause();
        }
        await launcher.click();
        await stage.getByRole('button', { name: item.back }).click();
        await launcher.click();
        await pause();
        assert(Math.abs(await heightOf() - expanded) < 4, 'original submode lost its independent height');
      }
      assert(await page.locator('.app-mode-pill').isVisible(), 'existing Modes launcher is missing');
      await page.evaluate(() => { location.hash = 'practice'; });
      await page.locator('.layout.mc-practice:not([hidden])').waitFor();
      await launcher.waitFor({ state: 'detached' });
    }

    console.log(`PASS ${item.mode} ${width}×${height}: stationary stage, working and controls, ${compact}→${expanded}px`);
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const item of cases) {
      for (const layout of layouts) await check(browser, item, layout);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
