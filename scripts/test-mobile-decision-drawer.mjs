// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chrome
// ARSENAL_URL=http://localhost:4321 node scripts/test-mobile-decision-drawer.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ARSENAL_URL ?? 'http://localhost:4321';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
const route = base + '/maths/decision-lab/#lp';
const storeKey = 'arsenal-drawer-snap:decision%3Alinear:controls';
try {
  for (const [device, layout] of [[devices['iPhone 13'], 'next'], [devices['iPhone 13'], 'classic'], [devices['Desktop Chrome'], 'next']]) {
    const context = await browser.newContext({ ...device, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(choice => localStorage.setItem('arsenal-layout', JSON.stringify(choice)), layout);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    const svg = page.getByRole('img', { name: 'Feasible region' });
    await svg.waitFor();

    if (layout === 'classic' || !device.isMobile) {
      assert.equal(await page.locator('.ui-persistent').count(), 0);
      assert.equal(await page.locator('main:not([hidden])>.side input[type=number]').count() > 0, true);
      assert.equal(await page.locator('main[data-app-workspace-manual]').count(), 0);
      if (device.isMobile) {
        await page.getByRole('tab', { name: 'Controls', exact: true }).tap();
        await page.locator('main:not([hidden])>.side input[type=number]').first().waitFor();
      }
      console.log('PASS unchanged', layout, device.isMobile ? 'phone' : 'desktop');
      await context.close();
      continue;
    }
    const launcher = page.locator('.ui-persistent-launcher');
    const shell = page.locator('.ui-persistent');
    const input = page.getByRole('spinbutton', { name: 'Objective x coefficient' });
    const notch = page.getByRole('button', { name: /make this panel taller/i });
    const activeStage = await svg.elementHandle();
    await launcher.tap();
    await page.waitForFunction(() => document.querySelector('.ui-persistent.open')?.offsetHeight > 100);
    const low = await shell.evaluate(el => el.offsetHeight);
    assert.equal(await page.locator('.app-deck-bar').count(), 0);
    assert.equal(await page.locator('.decision-linear-controls table.mx').count(), 1);
    assert.equal(await page.locator('main:not([hidden])>.side').count(), 0);
    await page.getByRole('button', { name: 'Shade R', exact: true }).tap();
    await page.locator('svg.lp polygon.feas').waitFor();
    assert.equal(await launcher.getAttribute('aria-expanded'), 'true');
    await input.tap();
    const originalInput = await input.elementHandle();
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, 'height', { configurable: true, value: window.innerHeight - 285 });
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('.ui-persistent-area')).insetBlockEnd) > 250);
    await input.press('Control+a');
    await input.pressSequentially('12');
    assert.equal(await input.inputValue(), '12');
    assert.equal(await originalInput.evaluate(e => e === document.activeElement && e.isConnected), true);
    assert.ok(await input.evaluate(e => e.getBoundingClientRect().bottom < window.visualViewport.height));
    assert.equal(await activeStage.evaluate(e => e === document.querySelector('svg.lp') && e.isConnected), true);
    assert.equal(await page.locator('.decision-linear-controls table.mx thead').innerText().then(t => t.includes('12x')), true);
    assert.equal(await page.evaluate(k => localStorage.getItem(k), storeKey), null);
    await notch.focus();
    await page.evaluate(() => {
      delete window.visualViewport.height;
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await page.waitForFunction(h => document.querySelector('.ui-persistent').offsetHeight === h, low);
    await notch.press('End');
    await page.waitForFunction(h => document.querySelector('.ui-persistent').offsetHeight > h, low);
    const high = await shell.evaluate(el => el.offsetHeight);
    assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)), storeKey), 'expanded');
    await notch.press('Escape');
    assert.equal(await launcher.evaluate(e => e === document.activeElement), true);

    // The site’s native dialog must accept the first tap while a nonmodal drawer is open.
    await launcher.tap();
    await page.waitForFunction(h => document.querySelector('.ui-persistent.open')?.offsetHeight === h, high);
    await page.getByRole('button', { name: 'Tools and settings' }).tap();
    const tools = page.getByRole('dialog', { name: 'Tools and settings' });
    await tools.waitFor();
    assert.equal(await tools.evaluate(el => el.matches('dialog:modal')), true);
    await tools.getByRole('button', { name: /ask kernel ai/i }).tap();
    const kernel = page.locator('#kernel-panel.open');
    await kernel.waitFor();
    assert.equal(await launcher.getAttribute('aria-expanded'), 'true');
    await kernel.getByRole('button', { name: 'Close Kernel' }).tap();
    await kernel.waitFor({ state: 'hidden' });
    assert.equal(await input.inputValue(), '12');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await launcher.tap();
    await page.waitForFunction(h => document.querySelector('.ui-persistent.open')?.offsetHeight === h, high);
    assert.equal(await input.inputValue(), '12');
    assert.deepEqual(errors, []);
    console.log('PASS Linear numeric entry, viewport shrink focus, results, native Tools/Kernel, saved manual height and reload', { low, high });
    await context.close();
  }
} finally {
  await browser.close();
}
