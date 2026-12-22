// Run against the local dev or built site. Set ARSENAL_URL, PLAYWRIGHT_MODULE, optionally CHROMIUM_EXECUTABLE.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const url = (process.env.ARSENAL_URL ?? 'http://127.0.0.1:4384') + '/physics/particle-lab/#detect';
try {
  for (const [width, height, mobile, layout] of [
    [320, 568, true, 'next'], [390, 844, true, 'next'], [667, 375, true, 'next'],
    [390, 844, true, 'classic'], [1280, 800, false, 'next'],
  ]) {
    const context = await browser.newContext({ ...(mobile ? devices['iPhone 13'] : {}), viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(([choice, theme]) => {
      localStorage.setItem('arsenal-layout', JSON.stringify(choice));
      localStorage.setItem('arsenal-mode', JSON.stringify(theme));
    }, [layout, width === 390 ? 'dark' : 'light']);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(url);
      const main = page.locator('main.det:not([hidden])');
      const stage = main.locator(':scope > .stage');
      const canvas = stage.locator('canvas').first();
      await canvas.waitFor();
      const launcher = page.locator('.ui-persistent-launcher');
      const select = name => stage.getByRole('button', { name });
      const drawer = page.locator('.ui-persistent');
      const checkInline = async () => {
        for (const name of ['Picked track', 'Key facts', 'What happened']) {
          assert.equal(await main.getByRole('region', { name, exact: true }).count(), 1);
          assert.equal(await drawer.getByRole('region', { name, exact: true }).count(), 0);
        }
        assert.equal(await canvas.evaluate(node => node === window.__detectorCanvas), true);
        assert.ok(await page.evaluate(() => document.body.scrollWidth <= document.documentElement.clientWidth));
      };
      if (!mobile || layout === 'classic') {
        assert.equal(await launcher.count(), 0);
        assert.equal(await main.getAttribute('data-app-workspace-manual'), null);
        const inline = main.locator(':scope > .side > section[aria-label="Controls"]');
        await inline.locator('button').filter({ hasText: /^Fire$/ }).waitFor({ state: mobile ? 'attached' : 'visible' });
        console.log('PASS legacy', layout, width);
        continue;
      }
      await launcher.waitFor();
      await canvas.evaluate(node => { window.__detectorCanvas = node; });
      assert.equal(await page.locator('.app-deck-bar').count(), 0);
      const open = async () => {
        const before = await stage.boundingBox();
        await launcher.tap();
        await drawer.locator('.sim-controls-content section[aria-label="Detector setup"]').waitFor();
        assert.deepEqual(await stage.boundingBox(), before);
        await checkInline();
      };
      const close = async () => {
        await drawer.getByRole('button', { name: 'Done', exact: true }).tap();
        await launcher.getByText('Controls', { exact: true }).waitFor();
      };

      await open();
      const notch = drawer.locator('button.ui-notch');
      await notch.press('End');
      await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight > innerHeight * .8);
      const momentum = drawer.getByRole('slider', { name: 'Beam momentum' });
      const reading = main.getByRole('region', { name: 'Collision readings' });
      const before = await reading.innerText();
      await momentum.press('End');
      assert.notEqual(await reading.innerText(), before);
      assert.equal(await drawer.getByRole('button', { name: 'Fire', exact: true }).count(), 0);
      await close();
      await select(/^Fire(?: again)?$/).tap();
      await select(/^Fire again$/).tap();
      assert.ok(await reading.locator('.hist button').count() >= 1);
      await reading.locator('.hist button').first().tap();
      await open();
      await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight > innerHeight * .8);
      assert.equal(await drawer.locator('.hist').count(), 0);
      await close();
      await select(/^Classic Events$/i).tap();
      await open();
      const events = drawer.getByRole('group', { name: 'Events', exact: true });
      const oldResult = await main.getByRole('region', { name: 'What happened' }).innerText();
      await events.getByRole('button').nth(1).tap();
      assert.notEqual(await main.getByRole('region', { name: 'What happened' }).innerText(), oldResult);
      await close();
      await select(/^Cloud chamber$/i).tap();
      await open();
      const sources = drawer.getByRole('group', { name: 'Sources', exact: true });
      const source = sources.getByRole('button').first();
      const pressed = await source.getAttribute('aria-pressed');
      await source.tap();
      assert.notEqual(await source.getAttribute('aria-pressed'), pressed);
      await drawer.locator('.mixes button').first().tap();
      assert.equal(await main.getByRole('region', { name: 'About the source' }).count(), 1);
      await close();
      await select(/^Collider detector/i).tap();
      await launcher.waitFor({ state: 'hidden' });
      const fire = main.getByRole('button', { name: 'One of each', exact: true });
      await fire.tap();
      await checkInline();
      assert.deepEqual(errors, []);
      console.log('PASS Collision lab / Classic events / Cloud chamber / Collider detector', width, height);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
