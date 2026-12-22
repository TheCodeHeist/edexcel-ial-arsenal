// ARSENAL_URL=http://localhost:4321 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-mobile-decision-setup-drawers.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base=(process.env.ARSENAL_URL ?? 'http://localhost:4321') + '/maths/decision-lab/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
try {
 for(const mode of ['sort','bins']){
  for(const [device,layout] of [[devices['iPhone 13'],'next'],[devices['iPhone 13'],'classic'],[devices['Desktop Chrome'],'next']]){
   const ctx=await browser.newContext({...device,reducedMotion:'reduce',serviceWorkers:'block'});
   await ctx.addInitScript(l=>localStorage.setItem('arsenal-layout',JSON.stringify(l)),layout);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'#'+mode);
   const main=page.locator('main.layout.dec-two:not([hidden])');
   const stage=main.locator('.stage'), board=stage.locator('.dec-board');
   await board.waitFor();
   const shell=page.locator('.ui-persistent'),dock=shell.locator('.ui-persistent-launcher');
   const item=page.getByRole('textbox',{name:/items \(comma-separated/i});
   const result=(await main.locator('aside.side').elementHandle());
   assert.ok(result);
   if(layout==='classic'||!device.isMobile){
    assert.equal(await dock.count(),0);
    if(device.isMobile) await page.getByRole('tab',{name:'Controls',exact:true}).tap();
    assert.ok(await item.evaluate(e=>e.closest('main')!==null));
    assert.deepEqual(errors,[]);
    console.log('PASS unchanged',mode,layout,device.isMobile?'phone':'desktop');
    await ctx.close();continue;
   }
   const key='arsenal-drawer-snap:'+encodeURIComponent('decision:'+mode)+':controls';
   const grip=shell.locator('.ui-notch');
   const bounds=await board.boundingBox();
   const stageNode=await stage.elementHandle();
   await dock.tap();
   await page.waitForFunction(()=>document.querySelector('.ui-persistent.open:not([data-moving])')?.offsetHeight>100);
   const compact=await shell.evaluate(e=>e.offsetHeight);
   assert.deepEqual(await board.boundingBox(),bounds);
   assert.equal(await page.locator('.app-deck-bar').count(),0);
   await main.getByRole('heading',{name:'The rule'}).waitFor();
   assert.equal(await shell.getByRole('heading',{name:'The rule'}).count(),0);
   assert.equal(await item.evaluate(e=>getComputedStyle(e).fontSize),'16px');
   await item.tap();
   const input=await item.elementHandle();
   await page.evaluate(()=>{const v=visualViewport;Object.defineProperty(v,'height',{configurable:true,value:innerHeight-245});v.dispatchEvent(new Event('resize'));});
   await page.waitForFunction(e=>{const r=e.getBoundingClientRect();return e===document.activeElement&&e===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)&&r.bottom<visualViewport.height;},input);
   await item.press('Control+a');await item.pressSequentially(mode==='sort'?'9, 2, 4':'7, 8, 9');
   assert.equal(await item.inputValue(),mode==='sort'?'9, 2, 4':'7, 8, 9');
   assert.ok(await input.evaluate(e=>e===document.activeElement&&e.isConnected));
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   const keyboard = async shown => {
    await page.evaluate(shown => {
     if (shown) Object.defineProperty(visualViewport,'height',{configurable:true,value:innerHeight-245});
     else delete visualViewport.height;
     visualViewport.dispatchEvent(new Event('resize'));
    }, shown);
   };
   const assertClosed=async()=>{
    await page.waitForFunction(()=>document.querySelector('.ui-persistent:not(.open):not([data-moving])')?.offsetHeight===52);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await dock.getAttribute('aria-expanded'),'false');
    assert.equal(await shell.evaluate(e=>e.offsetHeight),52);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   };
   const reopenCompact=async()=>{
    await keyboard(false);
    await dock.tap();
    await page.waitForFunction(h=>document.querySelector('.ui-persistent.open:not([data-moving])')?.offsetHeight===h,compact);
   };
   // Escape and Done must really close while the list input itself is focused.
   // A focusout restore queued by the keyboard must not reopen it or save a snap.
   await item.press('Escape');
   await assertClosed();
   assert.ok(await dock.evaluate(e=>e===document.activeElement));
   await reopenCompact();
   // The inset mock above is only for Escape: keeping it frozen through a
   // touch can move Done between mouse focusout and the synthesized click.
   // Tap the actual Done target with text focused, without the inset mock.
   await item.tap();
   await page.waitForFunction(e=>e===document.activeElement&&!!e.closest('.ui-persistent.open'),input);
   assert.equal(await dock.innerText(),'Done');
   await dock.tap();
   await assertClosed();
   await reopenCompact();
   if(mode==='bins'){
    assert.match(await main.locator('aside .eq').innerText(),/24 ÷ 20/);
    assert.equal(await shell.getByRole('heading',{name:'Lower bound'}).count(),0);
   }
   await grip.press('End');
   const expanded=await shell.evaluate(e=>e.offsetHeight); assert.ok(expanded>compact+50);
   await grip.press('Escape');assert.ok(await dock.evaluate(e=>e===document.activeElement));
   assert.ok(await stageNode.evaluate(e=>e.isConnected));
   const run=stage.getByRole('button',{name:'Run to the end'});
   await run.tap();
   if(mode==='sort'){
     await main.getByRole('heading',{name:'Your working'}).waitFor();
     assert.match(await main.locator('aside .work').innerText(),/Pass/);
     await stage.getByRole('button',{name:'Binary search',exact:true}).tap();
     await dock.tap();
     const target=shell.getByRole('spinbutton',{name:'Search for'});
     await target.tap();await target.press('Control+a');await target.pressSequentially('4');
     assert.equal(await target.inputValue(),'4');
     await grip.press('Escape');
     await run.tap();
     await board.locator('.cell.found').waitFor();
     assert.match(await board.locator('.cell.found').innerText(),/^4/);
   }else{
     assert.match(await stage.locator('.queue').innerText(),/All items packed/);
   }
   await page.reload();await dock.tap();
   await page.waitForFunction(h=>document.querySelector('.ui-persistent.open:not([data-moving])')?.offsetHeight===h,expanded);
   assert.equal(await item.inputValue(),mode==='sort'?'9, 2, 4':'7, 8, 9');
   await page.goto(base+'#practice');await dock.waitFor({state:'detached'});
   assert.deepEqual(errors,[]);
   console.log('PASS',mode,'stationary stage, native text/edit focus, live inline worked results, manual memory, Practice');
   await ctx.close();
  }
 }
}finally{await browser.close();}
