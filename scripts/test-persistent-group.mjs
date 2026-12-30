/* Test the opt-in multi-pane Drawer against a running Arsenal/Vite development server. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ARSENAL_URL || 'http://localhost:4328';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
const bounds = locator => locator.boundingBox();
const near = (a,b,what) => assert.ok(Math.abs(a-b) <= .9, `${what}: ${a} vs ${b}`);
const value = locator => locator.textContent();
const scrollTop = locator => locator.evaluate(element => element.scrollTop);

async function drawn(page, painted, expected) {
  // getAnimations() alone can race a rAF before SheetMotion enters.
  await page.waitForFunction(height => Math.abs(document.querySelector('.group-shell').getBoundingClientRect().height - height) < .9, expected);
  await painted.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished.catch(() => {}))));
}

try {
  for (const [width, height, reducedMotion] of [[390, 844, 'reduce'],[667, 375, 'no-preference']]) {
    const page = await browser.newPage({ ...devices['iPhone 13'], screen: {width,height}, viewport:{width,height}, reducedMotion });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && response.request().resourceType() === 'script')
        errors.push(`HTTP ${response.status()}: ${response.url()}`);
    });
    // A landscape lab can overflow the layout viewport without changing the
    // visible viewport, e.g. a negatively outset header with asymmetric insets.
    const wideStage = width > height ? '<div aria-hidden="true" style="width:calc(100dvw + 26px)"></div>' : '';
    await page.route(base + '/__persistent-group-test', route => route.fulfill({
      contentType:'text/html',
      body:`<!doctype html><html lang="en"><title>Persistent groups</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><script type="module" src="/scripts/fixtures/persistent-group.ts"></script><body style="margin:0;overflow-x:clip">${wideStage}</body>`,
    }));
    page.setDefaultTimeout(8000);
    const client = await page.context().newCDPSession(page);
    const insets = width === 667 ? {top:24,bottom:16,left:39,right:13} : undefined;
    if (insets) await client.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await page.goto(base + '/__persistent-group-test');
    const stock = page.getByRole('button', {name:'Stock',exact:true});
    const notebook = page.getByRole('button', {name:'Notebook',exact:true});
    const notch = page.getByRole('button', {name:/make this panel taller/i});
    const stage = page.getByRole('region', {name:'Stage',exact:true});
    const shell = page.locator('.group-shell');
    const dock = page.locator('.group-rail');
    const state = page.getByLabel('Drawer state');
    const stockBody = page.locator('.group-pane').first();
    const notebookBody = page.locator('.group-pane').last();
    try { await stock.waitFor({timeout:15000}); } catch (error) { console.error(errors, (await page.content()).slice(0,700)); throw error; }
    const dockBefore = await bounds(dock), stageBefore = await bounds(stage);
    await drawn(page,shell,dockBefore.height);
    const closed = await bounds(shell);
    near(height - (dockBefore.y + dockBefore.height),(insets?.bottom ?? 0)+8,'foundation dock gap');
    near(closed.x,dockBefore.x,'closed left');
    near(closed.width,dockBefore.width,'closed width');
    near(closed.y + closed.height,dockBefore.y + dockBefore.height,'closed bottom');
    near(dockBefore.x + dockBefore.width/2,width/2,'rail center');
    for(const button of [stock,notebook]) assert.ok((await bounds(button)).height >= 44);
    await stock.tap();
    await page.locator('.ui-persistent-group').evaluate(el => el.style.setProperty('--r-xl','31px'));
    const compact = Math.round(height * .5) + 4;
    const expanded = Math.min(Math.round(height * .94), height - 8 - (insets?.bottom ?? 0) - Math.max(16,(insets?.top ?? 0)+4)) + 4;
    await drawn(page,shell,compact);
    const compactFrame = await bounds(shell);
    assert.equal(await shell.evaluate(el=>getComputedStyle(el).borderTopLeftRadius),'24px','shared reference radius');
    near(compactFrame.y+compactFrame.height,dockBefore.y+dockBefore.height+4,'compact lip');
    assert.deepEqual(await bounds(dock),dockBefore);
    assert.deepEqual(await bounds(stage),stageBefore);
    assert.equal(await stock.getAttribute('aria-expanded'),'true');
    assert.equal(await stock.getAttribute('aria-controls'),await stockBody.getAttribute('id'));
    await page.getByRole('button',{name:'Stage action'}).tap();
    assert.equal(await value(page.getByLabel('Stage count')),'1');
    assert.equal(await stock.getAttribute('aria-expanded'),'true');

    // At its real compact stop the last item must be reachable, not below
    // the edge of a card clipped over an expanded-height scrollport.
    const last = page.getByRole('button',{name:'Last stock item'});
    await stockBody.evaluate(el => { el.scrollTop = el.scrollHeight; });
    assert.ok(await last.evaluate(node => {
      const b = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height-2));
    }));
    await last.tap();
    assert.equal(await value(page.getByLabel('Last stock count')),'1');

    const nativeTrigger=page.getByRole('button',{name:'Open native dialog'});
    await nativeTrigger.focus();
    await nativeTrigger.press('Enter');
    const native=page.getByRole('dialog',{name:'Independent native dialog'});
    await native.waitFor();
    assert.equal(await native.evaluate(el=>el.matches('dialog:modal')),true);
    await native.getByRole('button',{name:'Dialog action'}).tap();
    assert.equal(await value(native.getByLabel('Dialog count')),'1');
    await native.getByRole('button',{name:'Close native dialog'}).tap();
    await native.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Open native dialog');
    assert.equal(await stock.getAttribute('aria-expanded'),'true');
    const resizeKeyboard = shown => page.evaluate(shown => {
      if (shown) Object.defineProperty(window.visualViewport,'height',{configurable:true,value:document.documentElement.clientHeight - 108});
      else delete window.visualViewport.height;
      window.visualViewport.dispatchEvent(new Event('resize'));
    },shown);
    const groupKeyboard = () => dock.evaluate(el=>el.parentElement.style.getPropertyValue('--group-keyboard'));
    await nativeTrigger.press('Enter');
    await native.waitFor();
    const dialogSearch = native.getByRole('textbox',{name:'Dialog search'});
    await dialogSearch.focus();
    await resizeKeyboard(true);
    assert.equal(await groupKeyboard(),'0px','independent native dialog has no group keyboard inset');
    await page.keyboard.press('F2');   // the key removes the field itself, so press it on the page
    await native.waitFor({state:'detached'});
    await resizeKeyboard(false);
    assert.deepEqual(errors,[],'native dialog teardown while focused does not mutate Svelte state');
    await drawn(page,shell,compact);

    // The same physical surface follows the finger while the rail and stage
    // remain still. Content keeps a fixed reading width.
    const handle=await bounds(notch);
    const x=Math.round(handle.x+handle.width/2), y=Math.round(handle.y+handle.height/2);
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-20}]});
    await page.waitForFunction(()=>document.querySelector('.group-shell').hasAttribute('data-moving'));
    let previousHeight = (await bounds(shell)).height;
    const readingWidth = await page.locator('.group-pane:visible').evaluate(el=>el.offsetWidth);
    // Past half-way between the stops, so letting go at rest goes on to the upper one.
    for (const dy of [.3,.5,.7].map(part => Math.round((expanded-compact)*part))) {
      await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-dy}]});
      await page.waitForFunction(before=>document.querySelector('.group-shell').getBoundingClientRect().height>before,previousHeight);
      previousHeight = (await bounds(shell)).height;
      assert.equal(await page.locator('.group-pane:visible').evaluate(el=>el.offsetWidth),readingWidth);
      assert.equal(await shell.evaluate(el=>getComputedStyle(el).clipPath),'none');
      assert.deepEqual(await bounds(dock),dockBefore);
      assert.deepEqual(await bounds(stage),stageBefore);
    }
    // Rest before letting go: after a flick the browser itself ignores taps for about half a second.
    await page.waitForTimeout(150);
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await drawn(page,shell,expanded);
    assert.equal(await value(state),'stock:1:true:1');
    near((await bounds(shell)).y+expanded,dockBefore.y+dockBefore.height+4,'expanded lip');
    if (insets) {
      const frame = await bounds(shell);
      assert.ok(frame.x >= insets.left && frame.x + frame.width <= width - insets.right);
      near(frame.y,insets.top+4,'top notch clearance');
    }
    if(reducedMotion==='reduce') assert.equal(await shell.evaluate(el=>el.getAnimations().length),0);

    await stockBody.evaluate(el=>{el.scrollTop=330;});
    const savedStock = await scrollTop(stockBody);
    assert.ok(savedStock>0);
    await notebook.tap();
    await drawn(page,shell,expanded);
    assert.equal(await value(state),'notebook:1:true:1');
    await notebookBody.evaluate(el=>{el.scrollTop=164;});
    const savedNotebook = await scrollTop(notebookBody);
    await stock.tap();
    await page.waitForFunction(y=>document.querySelector('.group-pane:not([hidden])').scrollTop===y,savedStock);
    await notebook.tap();
    await page.waitForFunction(y=>document.querySelector('.group-pane:not([hidden])').scrollTop===y,savedNotebook);
    await stock.tap();
    await page.waitForFunction(y=>document.querySelector('.group-pane:not([hidden])').scrollTop===y,savedStock);
    assert.equal(await value(state),'stock:1:true:1');

    const part = page.getByRole('button',{name:'Drag part'});
    async function grab() {
      const physical = await bounds(part), x=Math.round(physical.x+physical.width*.45), y=Math.round(physical.y+physical.height*.45);
      const captureBefore=Number(await value(page.getByLabel('Capture events')));
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await page.waitForFunction(()=>document.querySelector('.ui-persistent-group').classList.contains('holding'));
      await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+8,y:y-4}]});
      await page.waitForFunction(n=>Number(document.querySelector('[aria-label="Capture events"]').textContent)>n,captureBefore);
      assert.deepEqual(await bounds(dock),dockBefore);
      assert.deepEqual(await bounds(stage),stageBefore);
      assert.equal(await shell.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
      assert.equal(await part.evaluate(el=>el.isConnected),true);
    }
    await grab();
    await client.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await page.waitForFunction(()=>!document.querySelector('.ui-persistent-group').classList.contains('holding'));
    assert.equal(await value(state),'stock:1:true:1');
    assert.equal(await scrollTop(stockBody),savedStock);
    assert.equal(await value(page.getByLabel('Placed')),'0');
    await drawn(page,shell,expanded);

    await grab();
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:30,y:70}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>document.querySelector('[aria-label="Placed"]').textContent === '1');
    await drawn(page,shell,dockBefore.height);
    assert.equal(await value(state),'stock:1:false:1');

    await notebook.focus();
    await notebook.press('Enter');
    await drawn(page,shell,expanded);
    assert.equal(await notch.evaluate(el=>el===document.activeElement),true);
    await notch.press('Escape');
    await drawn(page,shell,dockBefore.height);
    assert.equal(await notebook.evaluate(el=>el===document.activeElement),true);
    await notebook.tap();
    await drawn(page,shell,expanded);
    await notch.press('Home');
    await drawn(page,shell,compact);
    const note = page.getByRole('textbox',{name:'Note'});
    await note.focus();
    await drawn(page,shell,expanded);
    assert.equal(await value(state),'notebook:1:true:2');
    await note.press('Escape');
    await drawn(page,shell,dockBefore.height);
    // A pending auto-height restoration must not reopen the closed surface.
    await page.waitForTimeout(400);
    near((await bounds(shell)).height,dockBefore.height,'keyboard close remains parked');
    assert.equal(await notebook.evaluate(el=>el===document.activeElement),true);
    await notebook.tap();
    await drawn(page,shell,compact);
    await note.focus();
    await resizeKeyboard(true);
    await page.waitForFunction(()=>document.querySelector('.ui-persistent-group').style.getPropertyValue('--group-keyboard') === '108px');
    await note.press('F3');
    await note.waitFor({state:'detached'});
    await resizeKeyboard(false);
    await page.waitForFunction(()=>document.querySelector('.ui-persistent-group').style.getPropertyValue('--group-keyboard') === '0px');
    await drawn(page,shell,compact);
    assert.equal(await value(state),'notebook:0:true:2','focused pane input teardown restores height without saving a stop');
    assert.deepEqual(errors,[]);
    console.log(`PASS ${width}×${height} (${reducedMotion}): standard stops, no per-move reflow, last-item hit, native/dialog input teardown, retained capture/cancel/place, keyboard and stage hits`);
    await page.close();
  }
} finally {
  await browser.close();
}
