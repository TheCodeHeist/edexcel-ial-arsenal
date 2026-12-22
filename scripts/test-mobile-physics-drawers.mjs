// Run against a local dev server or a built site. See docs/sim-persistent-controls-consumer.md.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const base = process.env.ARSENAL_URL ?? 'http://127.0.0.1:4379';
const labs = [
  { route: 'projectile-lab', mode: 'launch', other: 'predict', stage: 'main.launch>.stage', scene: '.sky', extra: 'main.launch>.graph', settings: 'Launch settings', action: 'Fire' },
  { route: 'particle-lab', mode: 'accel', other: 'detect', stage: 'main.accel>.stage', scene: 'canvas', extra: 'main.accel>.explain', settings: 'Settings', action: /^(Play|Pause)$/ },
];
try {
  for (const lab of labs) for (const [device, layout] of [
    [devices['iPhone 13'], 'next'], [devices['iPhone 13 landscape'], 'next'],
    [devices['iPhone 13'], 'classic'], [devices['Desktop Chrome'], 'next'],
  ]) {
    const context = await browser.newContext({ ...device, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(choice => localStorage.setItem('arsenal-layout', JSON.stringify(choice)), layout);
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      page.setDefaultNavigationTimeout(60000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const route = `${base}/physics/${lab.route}/#`;
      await page.goto(route + lab.mode);
      const stage = page.locator(lab.stage);
      const scene = stage.locator(lab.scene).first();
      await scene.waitFor();
      const launcher = page.locator('.ui-persistent-launcher');
      const main = stage.locator('..');
      if (layout === 'classic' || !device.isMobile) {
        assert.equal(await launcher.count(), 0);
        assert.equal(await main.locator(':scope > .side').count(), 1);
        assert.equal(await main.getAttribute('data-app-workspace-manual'), null);
        console.log('PASS unchanged', lab.route, layout, device.isMobile ? 'phone' : 'desktop');
        continue;
      }
      await launcher.waitFor();
      assert.equal(await launcher.count(), 1);
      assert.equal(await main.getAttribute('data-app-workspace-manual'), '');
      assert.equal(await page.locator('.app-deck-bar').count(), 0);
      await page.locator(lab.extra).waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      // The accelerator's first live sample adds a time reading to the inline clock.
      // Measure the drawer only after that independent stage layout update.
      if (lab.mode === 'accel') await stage.locator('.clock .why').filter({ hasText: 'Real time since the start:' }).waitFor();
      await scene.evaluate(node => { window.__testedScene = node; });
      const before = await stage.boundingBox();
      const beforeScroll = await page.evaluate(() => scrollY);
      await launcher.tap();
      const pane = page.getByRole('region', { name: lab.settings, exact: true });
      await pane.waitFor();
      const justOpened = { box: await stage.boundingBox(), scroll: await page.evaluate(() => scrollY) };
      const first = pane.getByRole('slider').first();
      const oldValue = await first.inputValue();
      await first.press(Number(oldValue) === Number(await first.getAttribute('max')) ? 'ArrowLeft' : 'ArrowRight');
      assert.notEqual(await first.inputValue(), oldValue);
      assert.equal(await scene.evaluate(node => node === window.__testedScene), true);
      const after = await stage.boundingBox();
      if (Math.abs(before.y - after.y) >= 2 || Math.abs(before.height - after.height) >= 2) console.log({before, beforeScroll, justOpened, after, afterScroll: await page.evaluate(() => scrollY)});
      assert.ok(Math.abs(before.y - after.y) < 2 && Math.abs(before.height - after.height) < 2);
      const notch = page.locator('.ui-persistent button.ui-notch');
      await notch.press('End');
      const shell = page.locator('.ui-persistent');
      await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight > innerHeight * .8);
      const expanded = await shell.evaluate(node => node.offsetHeight);
      await notch.press('Escape');
      await launcher.waitFor();
      const action = stage.getByRole('button', { name: lab.action, exact: true });
      const priorAction = (await action.textContent()).trim();
      await action.tap();
      if (lab.mode === 'launch') await stage.getByRole('group', { name: 'Shots' }).waitFor();
      else await stage.getByRole('button', { name: priorAction === 'Play' ? 'Pause' : 'Play', exact: true }).waitFor();
      await launcher.tap();
      await page.waitForFunction(height => Math.abs(document.querySelector('.ui-persistent').offsetHeight - height) < 4, expanded);
      await page.goto(route + lab.other);
      await launcher.waitFor({ state: 'hidden' });
      assert.deepEqual(errors, []);
      console.log('PASS', lab.route, device.viewport.width, 'settings, stationary retained scene, stage action, snap memory, mode exclusion');
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
