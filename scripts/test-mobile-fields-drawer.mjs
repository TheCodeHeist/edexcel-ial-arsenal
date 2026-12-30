// ARSENAL_URL=http://127.0.0.1:4337 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-mobile-fields-drawer.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
const route = (process.env.ARSENAL_URL ?? 'http://127.0.0.1:4337') + '/physics/fields-lab/#lorentz';
try {
  for (const [device, layout, motion] of [
    [devices['iPhone 13'], 'next', 'no-preference'],
    [devices['iPhone 13 landscape'], 'next', 'reduce'],
    [devices['Desktop Chrome'], 'next', 'reduce'],
  ]) {
    const ctx = await browser.newContext({ ...device, reducedMotion: motion, serviceWorkers: 'block' });
    await ctx.addInitScript(choice => localStorage.setItem('arsenal-layout', JSON.stringify(choice)), layout);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(route);
    const stage = page.locator('main.fl-lor:not([hidden]) .stage');
    const canvas = stage.locator('canvas.fl-canvas');
    await canvas.waitFor();
    const dock = page.locator('.ui-persistent-launcher');
    if (!device.isMobile) {
      assert.equal(await dock.count(), 0);
      assert.equal(await page.locator('main.fl-lor:not([hidden])>.side').count(), 1);
      if (device.isMobile) {
        await page.getByRole('tab', { name: 'Controls', exact: true }).tap();
        await page.getByRole('region', { name: 'Field parameters' }).waitFor();
      }
      console.log('PASS unchanged', layout, device.isMobile ? 'phone' : 'desktop');
      await ctx.close();
      continue;
    }
    const choices = stage.getByRole('group', { name:'Choose a particle' });
    assert.equal(await choices.evaluate(e => e.parentElement.hasAttribute('data-carousel-lab')), true);
    const option = choices.getByRole('button', { name:/proton/i });
    await option.tap();
    assert.equal(await option.getAttribute('aria-pressed'), 'true');
    const shell = page.locator('.ui-persistent');
    const field = page.getByRole('region', { name: 'Field parameters' }).locator('input').first();
    const geometry = () => canvas.boundingBox();
    const stageGeometry = () => stage.boundingBox();
    const settle = async () => {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForFunction(() => !document.querySelector('.ui-persistent[data-moving]'));
    };
    await canvas.evaluate(async e => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.allSettled(e.closest('main').getAnimations().map(a => a.finished));
      window.__fieldsStageCanvas = e;
    });
    const stageBox = await stageGeometry(), canvasBox = await geometry();
    const closed = await shell.boundingBox();
    await dock.tap();
    await settle();
    const open = await shell.boundingBox();
    assert.ok(open.width > closed.width + 100 && open.height > closed.height + 50);
    assert.ok(Math.abs((open.y + open.height) - (closed.y + closed.height) - 4) <= 1, 'open panel reaches its 4px lip below the dock');
    assert.deepEqual(await stageGeometry(), stageBox);
    assert.deepEqual(await geometry(), canvasBox);
    assert.equal(await page.locator('.app-deck-bar').count(), 0);

    await field.tap();
    await field.focus();
    const reading = page.getByRole('region', { name: 'Equations and facts' }).locator('dd').nth(1);
    const prior = await reading.textContent();
    await field.press('ArrowRight');
    assert.notEqual(await reading.textContent(), prior);
    await page.keyboard.press('Escape');
    await settle();
    assert.equal(await dock.evaluate(e => e === document.activeElement), true);
    await dock.tap();
    await settle();
    const notch = page.locator('.ui-persistent .ui-notch');
    const bar = await notch.boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const x = bar.x + bar.width / 2, y = bar.y + bar.height / 2;
    const delta = Math.max(50, Math.floor((y - 6) * .75));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - delta * i / 8 }] });
      await page.waitForTimeout(20);
    }
    await page.waitForFunction(() => document.querySelector('.ui-persistent[data-dragging]'), { timeout: 2000 });
    assert.equal(await shell.getAttribute('data-dragging'), '');
    assert.equal(await shell.evaluate(e => getComputedStyle(e).clipPath), 'none');
    assert.ok((await shell.boundingBox()).height > open.height + 10, 'finger changes physical sheet height');
    assert.deepEqual(await geometry(), canvasBox);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle();
    await notch.press('End');
    await settle();
    const tall = await shell.boundingBox();
    assert.ok(tall.height > open.height + 45);
    assert.deepEqual(await geometry(), canvasBox);
    assert.ok(await canvas.evaluate(e => e === window.__fieldsStageCanvas));
    const body = page.locator('.ui-persistent-body');
    assert.equal(await body.evaluate(e => getComputedStyle(e).scrollbarWidth), 'none');
    // Native dialog must win the top layer without rewriting the lab's state.
    // The almost-full panel can geometrically cover the top tools in a short viewport,
    // so return compact (after proving full memory via reload).
    await page.reload();
    await dock.tap();
    await page.waitForFunction(() => document.querySelector('.ui-persistent.open') !== null);
    await settle();
    assert.equal((await shell.boundingBox()).height, tall.height);
    await notch.press('Home');
    await settle();
    await page.getByRole('button', { name: 'Tools and settings' }).tap();
    await page.getByRole('dialog', { name: 'Tools and settings' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Tools and settings' }).waitFor({state:'hidden'});
    await page.locator('.app-mode-pill').tap();
    const modes = page.getByRole('dialog', { name: 'Switch Fields Lab mode' });
    const choice = modes.getByRole('button', { name: 'Practice' });
    await choice.tap({timeout:5000});
    await page.waitForURL('**/#practice');
    await dock.waitFor({ state: 'detached' });
    assert.equal(await page.locator('main[data-app-workspace-manual]').count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS actual Fields morph, stationary canvas, control/readout, memory, focus, native Tools/Modes', device.viewport, motion, { low: open.height, tall: tall.height });
    await ctx.close();
  }
} finally {
  await browser.close();
}
