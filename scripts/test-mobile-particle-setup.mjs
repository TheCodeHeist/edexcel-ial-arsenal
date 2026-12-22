// Test with a local dev server or built site. Set ARSENAL_URL, PLAYWRIGHT_MODULE, and optionally CHROMIUM_EXECUTABLE.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const url = (process.env.ARSENAL_URL ?? 'http://127.0.0.1:4383') + '/physics/particle-lab/';
const variants = [
  { mode: 'nucleus', cls: 'particle-scatter', setup: 'Set-up', output: 'Results', strip: 'Foil' },
  { mode: 'matter', cls: 'matter', setup: 'Settings', output: 'Energy before and after', strip: 'Particle and antiparticle' },
];
try {
  for (const [width, height, mobile, layout, theme] of [
    [320, 568, true, 'next', 'light'], [390, 844, true, 'next', 'dark'], [667, 375, true, 'next', 'light'],
    [390, 844, true, 'classic', 'light'], [1280, 800, false, 'next', 'dark'],
  ]) {
    const context = await browser.newContext({ ...(mobile ? devices['iPhone 13'] : {}), viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(([choice, color]) => {
      localStorage.setItem('arsenal-layout', JSON.stringify(choice));
      localStorage.setItem('arsenal-mode', JSON.stringify(color));
    }, [layout, theme]);
    try {
      for (const spec of variants) {
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(url + '#' + spec.mode);
        const main = page.locator(`main.${spec.cls}:not([hidden])`);
        const stage = main.locator(':scope > .stage');
        const canvas = stage.locator('canvas').first();
        await canvas.waitFor();
        const launcher = page.locator('.ui-persistent-launcher');
        if (!mobile || layout === 'classic') {
          assert.equal(await launcher.count(), 0);
          assert.equal(await main.getAttribute('data-app-workspace-manual'), null);
          assert.equal(await main.locator(`:scope > .side > section[aria-label="${spec.setup}"]`).count(), 1);
          console.log('PASS legacy', spec.mode, width, layout);
          await page.close();
          continue;
        }

        await launcher.waitFor();
        assert.equal(await launcher.count(), 1);
        assert.equal(await page.locator('.app-deck-bar').count(), 0);
        assert.equal(await main.getAttribute('data-app-workspace-manual'), '');
        const readings = main.getByRole('region', { name: 'Readings', exact: true });
        const working = main.getByRole('region', { name: 'Working', exact: true });
        const results = main.getByRole('region', { name: spec.output, exact: true });
        await results.waitFor();
        assert.equal(await readings.getByRole('slider').count(), 0);
        assert.equal(await working.count(), 1);
        await canvas.evaluate(node => { window.__particleCanvas = node; });
        const stageBox = await stage.boundingBox();
        await launcher.tap();
        const drawer = page.locator('.ui-persistent');
        const setup = drawer.getByRole('region', { name: spec.setup, exact: true });
        await setup.waitFor();
        assert.equal(await drawer.getByRole('region', { name: /^(Readings|Working|Results|Energy before and after)$/ }).count(), 0);
        const control = setup.getByRole('slider').first();
        const previous = await control.inputValue();
        const before = await readings.innerText();
        await control.press(Number(previous) === Number(await control.getAttribute('max')) ? 'ArrowLeft' : 'ArrowRight');
        assert.notEqual(await control.inputValue(), previous);
        assert.notEqual(await readings.innerText(), before);
        const stripHost = spec.mode === 'nucleus' ? setup : stage;
        assert.equal(await stripHost.locator(`[data-carousel-lab] [aria-label="${spec.strip}"]`).count(), 1);
        assert.ok(await page.evaluate(() => document.body.scrollWidth <= document.documentElement.clientWidth));
        assert.equal(await canvas.evaluate(node => node === window.__particleCanvas), true);
        assert.deepEqual(await stage.boundingBox(), stageBox);

        const notch = drawer.locator('button.ui-notch');
        await notch.press('End');
        await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight > innerHeight * .8);
        await notch.press('Escape');
        await launcher.waitFor();
        const play = stage.locator('button.playbtn');
        const initial = (await play.textContent()).trim();
        await play.click();
        assert.notEqual((await play.textContent()).trim(), initial);
        await launcher.tap();
        await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight > innerHeight * .8);
        assert.deepEqual(errors, []);
        console.log('PASS', spec.mode, width, theme, 'controls only, live inline readings/results, shared Carousel, stationary stage, no page overflow, remembered snap');
        await page.close();
      }
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
