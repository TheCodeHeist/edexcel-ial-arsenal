/* Requires Playwright in a throwaway workspace; see design-system/ui/drawer.md. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { source: axeSource } = require('axe-core');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ARSENAL_URL || 'http://localhost:4328';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox'] });
async function verifyVisibleViewport(width, height, insets = undefined) {
  const page = await browser.newPage({ ...devices['iPhone 13'], screen:{width,height}, viewport:{width,height},
    reducedMotion:process.env.DRAWER_MOTION === 'normal' ? 'no-preference' : 'reduce' });
  try {
    const client = await page.context().newCDPSession(page);
    if (insets) await client.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await page.route(base + '/__persistent-overflow-test', route => route.fulfill({
      contentType:'text/html',
      body:'<!doctype html><html lang="en"><title>Persistent drawer viewport fixture</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><script type="module" src="/scripts/fixtures/persistent-drawer.ts"></script><body style="margin:0;overflow-x:clip"><div aria-hidden="true" style="width:calc(100dvw + 26px);height:1px"></div></body>',
    }));
    await page.goto(base + '/__persistent-overflow-test');
    const launcher = page.getByRole('button', {name:'Controls',exact:true});
    const shell = page.locator('.ui-persistent');
    await launcher.waitFor();
    const dimensions = await page.evaluate(() => [visualViewport.width,visualViewport.height,innerWidth,innerHeight]);
    assert.deepEqual(dimensions.slice(0,2),[width,height]);
    const safeBelow = 8 + (insets?.bottom ?? 0);
    async function checkAnchor(visualBottom) {
      await page.waitForFunction(([x,y]) => {
        const el = document.querySelector('.ui-persistent');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return Math.abs(r.left+r.width/2-x)<1 && Math.abs(r.bottom-y-(el.classList.contains('open')?4:0))<1;
      },[width/2,visualBottom-safeBelow],{timeout:6000});
    }
    await checkAnchor(height);
    await launcher.tap();
    const notch = page.getByRole('button', {name:/make this panel taller/i});
    await notch.waitFor();
    await checkAnchor(height);
    const field = page.getByRole('spinbutton', {name:'Number'});
    await field.focus();
    await page.evaluate(keyboardHeight => {
      Object.defineProperty(visualViewport,'height',{configurable:true,value:keyboardHeight});
      visualViewport.dispatchEvent(new Event('resize'));
    },height-108);
    await checkAnchor(height-108);
    assert.equal(await shell.evaluate(el=>el.parentElement.style.getPropertyValue('--persistent-keyboard')),'108px');
    assert.equal(await field.evaluate(el=>document.activeElement===el),true);
    // Typing with the keyboard up: the whole panel fits above it, and the field is really there to tap.
    await page.waitForFunction(() => {
      const panel = document.querySelector('.ui-persistent').getBoundingClientRect(), field = document.activeElement;
      const r = field.getBoundingClientRect();
      return panel.top >= 0 && field === document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
    },null,{timeout:6000});
    await notch.focus();
    await page.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); });
    await checkAnchor(height);
    assert.equal(await shell.evaluate(el=>el.parentElement.style.getPropertyValue('--persistent-keyboard')),'0px');
    console.log(`persistent viewport PASS ${width}×${height} (fixed layout ${dimensions[2]}×${dimensions[3]}): centered and safe closed/open, including keyboard shrink`);
  }finally{await page.close();}
}

try {
  await verifyVisibleViewport(320,568);
  await verifyVisibleViewport(667,375,{top:24,bottom:16,left:39,right:13});
  const page = await browser.newPage({ ...devices['iPhone 13'], reducedMotion: process.env.DRAWER_MOTION === 'normal' ? 'no-preference' : 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(base + '/__persistent-drawer-test', route => route.fulfill({
    contentType:'text/html',
    body:'<!doctype html><html lang="en"><title>Persistent drawer fixture</title><meta name="viewport" content="width=device-width, initial-scale=1"><script type="module" src="/scripts/fixtures/persistent-drawer.ts"></script>',
  }));
  page.setDefaultTimeout(6000);
  await page.goto(base + '/__persistent-drawer-test');
  const legacy = await page.evaluate(async () => {
    const { SheetMotion } = await import('/src/components/ui/dialog/sheet.ts');
    const el = document.createElement('div');
    const handle = document.createElement('div');
    handle.setAttribute('data-drag-handle', '');
    el.append(handle);
    document.body.append(el);
    let calls = 0;
    const motion = new SheetMotion({
      root:el, target:el, measure:() => ({offsets:[20,0],closed:400}),
      place:() => {}, frame:() => ({}), held:() => {},
      settled:() => { if (++calls <= 6) window.dispatchEvent(new Event('resize')); },
    }, () => ({snap:0,dismissible:true,closeThreshold:.3,onSnap:() => {},onDismiss:() => {}}));
    try {
      motion.enter();
      const beforeAnimation = calls;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise(r => setTimeout(r, 440));
      const afterAnimation = calls;
      window.dispatchEvent(new Event('resize'));
      const afterResize = calls;
      handle.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:17}));
      window.dispatchEvent(new PointerEvent('pointerup',{pointerId:17}));
      return [beforeAnimation, afterAnimation, afterResize, calls];
    } finally { motion.destroy(); el.remove(); }
  });
  assert.deepEqual(legacy, [0,1,1,1], 'legacy settled callback runs only for completed motion');
  const launcher = page.locator('.ui-persistent-launcher[aria-expanded=false]');
  const done = page.locator('.ui-persistent-launcher[aria-expanded=true]');
  const notch = page.getByRole('button', {name:/make this panel taller/i});
  const stage = page.getByRole('button', {name:'Stage action'});
  const input = page.getByRole('spinbutton', {name:'Number'});
  const shell = page.locator('.ui-persistent');
  const record = () => page.getByLabel('Snap state').textContent();
  const compact = await page.evaluate(() => Math.round(document.documentElement.clientHeight * .50)+4);
  const expanded = await page.evaluate(() => Math.round(document.documentElement.clientHeight * .94)+4);
  const motionHeight = () => shell.evaluate(el => el.offsetHeight);
  const resizeKeyboard = (shown) => page.evaluate(shown => {
    if (shown) Object.defineProperty(window.visualViewport, 'height', { configurable:true, value: window.innerHeight - 285 });
    else delete window.visualViewport.height;
    window.visualViewport.dispatchEvent(new Event('resize'));
  }, shown);
  const outside = page.getByRole('textbox', {name:'Outside note'});
  async function verifyOutsideText(height) {
    await outside.focus();
    await resizeKeyboard(true);
    await outside.fill('stage text still works');
    assert.equal(await outside.evaluate(el => document.activeElement === el),true);
    assert.equal(await motionHeight(),height);
    assert.equal(await record(),'0:0:0');
    assert.equal(await shell.evaluate(el => getComputedStyle(el.parentElement).getPropertyValue('--persistent-keyboard').trim()), '0px');
    await resizeKeyboard(false);
  }
  await launcher.waitFor();
  assert.equal(Math.round((await shell.boundingBox()).height), 52);
  await verifyOutsideText(52);
  await launcher.tap();
  await notch.waitFor();
  const region = page.getByRole('region', {name:'Controls'});
  assert.equal(await region.count(), 1);
  assert.equal(await launcher.count(), 0);
  assert.equal(await done.getAttribute('aria-expanded'), 'true');
  assert.equal(await done.getAttribute('aria-controls'), await region.getAttribute('id'));
  await page.waitForFunction(h => document.querySelector('.ui-persistent').offsetHeight === h, compact);
  await verifyOutsideText(compact);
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
  await dialogTrigger.press('Enter');
  await dialog.waitFor();
  const dialogSearch = dialog.getByRole('textbox', {name:'Dialog search'});
  await dialogSearch.focus();
  await resizeKeyboard(true);
  await dialogSearch.press('F2');
  await dialog.waitFor({state:'detached'});
  await resizeKeyboard(false);
  assert.deepEqual(errors, [], 'removing a native dialog with focused input must not mutate Svelte state during teardown');

  await stage.tap();
  assert.equal(await page.getByLabel('Stage count').textContent(), '2');
  assert.equal(await done.getAttribute('aria-expanded'), 'true');
  await input.focus();
  await resizeKeyboard(true);
  await input.pressSequentially('123');
  assert.equal(await input.inputValue(), '123');
  assert.equal(await input.evaluate(el => document.activeElement === el), true);
  assert.equal(await record(), '1:0:0');
  await notch.focus();
  await page.waitForFunction(() => document.querySelector('[aria-label="Snap state"]').textContent === '0:0:0');
  await resizeKeyboard(false);

  // Escape and Done both blur the field; its queued focusout must not reopen
  // the modal geometry or overwrite the user's manually remembered stop.
  for (const method of ['Escape', 'Done']) {
    await input.tap();
    assert.equal(await input.evaluate(el => document.activeElement === el), true);
    // Exercise Escape while the keyboard is up, and a trusted Done tap with
    // native input focus (no independent synthetic keyboard geometry during the tap).
    if (method === 'Escape') await resizeKeyboard(true);
    await page.waitForFunction(inset => {
      const el = document.querySelector('.ui-persistent');
      return document.querySelector('[aria-label="Snap state"]').textContent === '1:0:0'
        && !el.hasAttribute('data-moving') && el.parentElement.style.getPropertyValue('--persistent-keyboard') === inset;
    }, method === 'Escape' ? '285px' : '0px');
    if (method === 'Escape') await page.keyboard.press('Escape');
    else await done.tap();
    await launcher.waitFor();
    if (method === 'Escape') await resizeKeyboard(false);
    // Wait through the close and any stale focusout snap transition.
    await page.waitForTimeout(380);
    assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
    assert.equal(await launcher.evaluate(el => document.activeElement === el), true);
    // As wide as its launcher, whatever the fonts on this machine make of that.
    const pill = await page.locator('.ui-persistent-rail').evaluate(el => el.offsetWidth);
    assert.ok(pill >= 44 && pill < 200, 'launcher width ' + pill);
    assert.deepEqual(await shell.evaluate(el => [el.offsetWidth, el.offsetHeight]), [pill, 52], method);
    assert.equal(await shell.evaluate(el => el.parentElement.style.getPropertyValue('--persistent-keyboard')), '0px');
    assert.equal((await record()).split(':').slice(1).join(':'), '0:0', 'typing did not save a stop');
    await launcher.tap();
    await page.waitForFunction(h => {
      const el = document.querySelector('.ui-persistent');
      return el.offsetHeight === h && !el.hasAttribute('data-moving');
    }, compact);
    assert.equal(await record(), '0:0:0', 'reopens at the remembered compact stop');
    console.log('PASS focused ' + method + ' closes to the pill and preserves snap memory');
  }

  await notch.press('End');
  assert.equal(await record(), '1:1:1');
  await notch.press('Escape');
  await launcher.waitFor();
  assert.equal(await launcher.evaluate(el => document.activeElement === el), true);
  await launcher.tap();
  await done.waitFor();
  assert.equal(await record(), '1:1:1');
  await page.waitForFunction(h => {
    const el = document.querySelector('.ui-persistent');
    return el.offsetHeight === h && !el.hasAttribute('data-moving');
  }, expanded);
  const handle = await notch.boundingBox();
  const client = await page.context().newCDPSession(page);
  const x = Math.round(handle.x + handle.width / 2), y = Math.round(handle.y + handle.height / 2);
  await client.send('Input.dispatchTouchEvent',{ type:'touchStart',touchPoints:[{x,y}] });
  const expandedHeight = (await shell.boundingBox()).height;
  await client.send('Input.dispatchTouchEvent',{ type:'touchMove',touchPoints:[{x,y:y+120}] });
  await page.waitForFunction(y => document.querySelector('.ui-persistent .ui-notch').getBoundingClientRect().y > y + 90, handle.y);
  assert.ok(await motionHeight() < expandedHeight-90, 'physical height follows the finger');
  assert.equal(await shell.evaluate(el => el.hasAttribute('data-moving')), true);
  assert.equal(await shell.evaluate(el => getComputedStyle(el).clipPath), 'none');
  const stageBounds = await stage.boundingBox();
  const railBounds = await page.locator('.ui-persistent-rail').boundingBox();
  const widths = [await shell.evaluate(el=>el.getBoundingClientRect().width)];
  const readingWidth = await shell.locator('.ui-persistent-body').evaluate(el=>el.offsetWidth);
  for(let d=180; d<=480; d+=60) {
    await client.send('Input.dispatchTouchEvent',{ type:'touchMove',touchPoints:[{x,y:y+d}] });
    widths.push(await shell.evaluate(el=>el.getBoundingClientRect().width));
    assert.equal(await shell.locator('.ui-persistent-body').evaluate(el=>el.offsetWidth),readingWidth);
    assert.deepEqual(await page.locator('.ui-persistent-rail').boundingBox(),railBounds);
  }
  assert.ok(widths.at(-1)<widths[0], 'below compact the actual width narrows with the finger');
  assert.ok(widths.every((w,i)=>!i||w<=widths[i-1]+1), 'width follows downward drag monotonically');
  assert.deepEqual(await stage.boundingBox(), stageBounds, 'drawer motion never moves the stage');
  await client.send('Input.dispatchTouchEvent',{ type:'touchEnd',touchPoints:[] });
  await launcher.waitFor();
  await page.waitForFunction(() => document.querySelector('.ui-persistent').offsetHeight === 52);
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
  console.log('PASS persistent drawer: shared snaps, shared physical pull geometry, outside/inside keyboard and visualViewport focus, independent snap callback, stage and Kernel hit tests, native dialog first tap and focus restoration, Escape, touch dismiss, closed resize.');
} finally {
  await browser.close();
}
