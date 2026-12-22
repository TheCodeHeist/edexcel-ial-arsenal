/* Requires Playwright in a throwaway workspace; see design-system/ui/drawer.md. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { source: axeSource } = require('axe-core');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ARSENAL_URL || 'http://localhost:4328';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(base + '/__persistent-drawer-test', route => route.fulfill({
    contentType:'text/html',
    body:'<!doctype html><html lang="en"><title>Persistent drawer fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><script type="module" src="/scripts/fixtures/persistent-drawer.ts"></script>',
  }));
  page.setDefaultTimeout(6000);
  await page.goto(base + '/__persistent-drawer-test');
  const launcher = page.getByRole('button', {name:'Controls', exact:true});
  const done = page.getByRole('button', {name:'Done', exact:true});
  const notch = page.getByRole('button', {name:/make this panel taller/i});
  const stage = page.getByRole('button', {name:'Stage action'});
  const input = page.getByRole('spinbutton', {name:'Number'});
  const shell = page.locator('.ui-persistent');
  const record = () => page.getByLabel('Snap state').textContent();
  await launcher.waitFor();
  assert.equal(Math.round((await shell.boundingBox()).height), 52);
  await launcher.tap();
  await notch.waitFor();
  const region = page.getByRole('region', {name:'Controls'});
  assert.equal(await region.count(), 1);
  assert.equal(await launcher.count(), 0);
  assert.equal(await done.getAttribute('aria-expanded'), 'true');
  assert.equal(await done.getAttribute('aria-controls'), await region.getAttribute('id'));
  await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight === 260);
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => (await window.axe.run('.ui-persistent-area')).violations);
  assert.deepEqual(violations.map(v => v.id), []);
  await stage.tap();
  assert.equal(await page.getByLabel('Stage count').textContent(), '1');
  const kernel = page.locator('#kernel-panel').getByRole('button', {name:'Kernel action'});
  await kernel.tap();
  assert.equal(await page.getByLabel('Kernel count').textContent(), '1');
  assert.equal(await done.getAttribute('aria-expanded'), 'true');

  const dialogTrigger = page.getByRole('button', {name:'Open native dialog'});
  await dialogTrigger.focus();
  await dialogTrigger.press('Enter');
  const dialog = page.getByRole('dialog', {name:'Native dialog test'});
  await dialog.waitFor();
  assert.equal(await dialog.evaluate(el => el.matches('dialog:modal')), true);
  const dialogAction = dialog.getByRole('button', {name:'Dialog action'});
  await dialogAction.tap();
  assert.equal(await dialog.getByLabel('Dialog count').textContent(), '1');
  await dialog.getByRole('button', {name:'Close native dialog'}).tap();
  await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Open native dialog');
  await stage.tap();
  assert.equal(await page.getByLabel('Stage count').textContent(), '2');
  assert.equal(await done.getAttribute('aria-expanded'), 'true');
  await input.focus();
  const actualInset = await page.evaluate(() => {
    Object.defineProperty(window.visualViewport, 'height', { configurable:true, value: window.innerHeight - 285 });
    window.visualViewport.dispatchEvent(new Event('resize'));
    return true;
  });
  assert.ok(actualInset);
  await input.pressSequentially('123');
  assert.equal(await input.inputValue(), '123');
  assert.equal(await input.evaluate(el => document.activeElement === el), true);
  assert.equal(await record(), '1:0:0');
  await notch.focus();
  await page.waitForFunction(() => document.querySelector('[aria-label="Snap state"]').textContent === '0:0:0');
  await page.evaluate(() => {
    delete window.visualViewport.height;
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await notch.press('End');
  assert.equal(await record(), '1:1:1');
  await notch.press('Escape');
  await launcher.waitFor();
  assert.equal(await launcher.evaluate(el => document.activeElement === el), true);
  await launcher.tap();
  await done.waitFor();
  assert.equal(await record(), '1:1:1');
  await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight === 640);
  const handle = await notch.boundingBox();
  const client = await page.context().newCDPSession(page);
  const x = Math.round(handle.x + handle.width / 2), y = Math.round(handle.y + handle.height / 2);
  await client.send('Input.dispatchTouchEvent',{ type:'touchStart',touchPoints:[{x,y}] });
  const expandedHeight = (await shell.boundingBox()).height;
  await client.send('Input.dispatchTouchEvent',{ type:'touchMove',touchPoints:[{x,y:y+120}] });
  await page.waitForFunction(h => document.querySelector('.ui-persistent').offsetHeight < h, expandedHeight);
  for(let d=180; d<=480; d+=60)
    await client.send('Input.dispatchTouchEvent',{ type:'touchMove',touchPoints:[{x,y:y+d}] });
  await client.send('Input.dispatchTouchEvent',{ type:'touchEnd',touchPoints:[] });
  await launcher.waitFor();
  await page.setViewportSize({width: 667, height: 375});
  assert.equal(Math.round((await shell.boundingBox()).height),52);
  const requireDone = page.getByRole('button',{name:'Require Done'});
  await requireDone.press('Enter');
  assert.equal(await requireDone.getAttribute('aria-pressed'), 'true');
  await launcher.tap();
  await notch.press('Escape');
  assert.equal(await done.getAttribute('aria-expanded'), 'true');
  await done.tap();
  await launcher.waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS persistent drawer: reduced motion, keyboard and visualViewport focus, independent snap callback, stage and Kernel hit tests, native dialog first tap and focus restoration, Escape, touch dismiss, closed resize.');
} finally {
  await browser.close();
}
