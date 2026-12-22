const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = process.argv[2] || process.env.BASE_URL || 'http://localhost:4321';
const cases = [
  { mode: 'inclined', heading: /Edexcel Working/, input: ['slider', /Angle θ/], transport: /^(Slide|Resume|Pause)$/ },
  { mode: 'pulleys', heading: /Connected-Particle Equations/, input: ['spinbutton', /Mass m₁/],
    transport: /^(Release|Resume|Pause)$/, sub: { pick: /Vertical Atwood/, back: /Rough Slope/, input: ['slider', /Drop height/] } },
  { mode: 'moments', heading: /Equilibrium Equations/, input: ['spinbutton', /Beam mass/],
    sub: { pick: /Ladder \(M2\)/, back: /Beam \(M1\)/, input: ['slider', /Angle to ground/], figure: /Ladder resting/ } },
  { mode: 'collisions', heading: /Edexcel Working/, input: ['spinbutton', /Mass A/], transport: /^(Collide|Resume|Pause)$/,
    sub: { pick: /2D Impulse/, back: /1D Impact/, input: ['spinbutton', /^u_x$/], figure: /2D velocity and impulse/ } },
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
    if (item.mode === 'inclined') assert(await stage.locator('.mc-ebars').isVisible(), 'energy chart left the stage');
    const compact = await heightOf();
    await notch.press('End');
    await pause();
    const expanded = await heightOf();
    assert(expanded > compact + 15, 'notch did not expand the sheet');
    await stepControl(panel, item.input);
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
      if (item.sub) {
        await launcher.click();
        await stage.getByRole('button', { name: item.sub.pick }).click();
        if (item.sub.figure) assert(await stage.getByRole('img', { name: item.sub.figure }).isVisible());
        await launcher.click();
        await pause();
        assert(Math.abs(await heightOf() - compact) < 4, 'new submode inherited another submode’s height');
        await notch.press('End');
        await pause();
        await stepControl(panel, item.sub.input);
        await notch.press('Home');
        await pause();
        await launcher.click();
        await stage.getByRole('button', { name: item.sub.back }).click();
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
    const selected = process.env.MECHANICS_MODES?.split(',');
    for (const item of cases.filter((entry) => !selected || selected.includes(entry.mode))) {
      for (const layout of layouts) await check(browser, item, layout);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
