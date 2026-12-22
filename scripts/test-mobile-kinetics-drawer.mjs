// Test an actual Kinetics route against a local dev server or built site.
// ARSENAL_URL=http://127.0.0.1:4382 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/test-mobile-kinetics-drawer.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});try{
 const page=await b.newPage({...devices['iPhone 13'],viewport:{width:390,height:820},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
 await page.addInitScript(()=>{if(!localStorage.getItem('arsenal-layout'))localStorage.setItem('arsenal-layout','"next"')});
 const url=(process.env.ARSENAL_URL ?? 'http://127.0.0.1:4382')+'/chemistry/kinetics-lab/';
 const route=m=>page.goto(url+'?mode='+m+'#'+m,{waitUntil:'domcontentloaded'});
 const group=page.getByRole('group',{name:'Kinetics workspace panels'});
 const controls=group.getByRole('button',{name:'Controls'}),learn=group.getByRole('button',{name:'Learn'});
 const shell=page.locator('.ui-persistent-group .group-shell');
 const panel=()=>page.locator('.group-pane:visible');
 const state=async full=>{await page.waitForFunction(full=>{const h=document.querySelector('.group-shell').offsetHeight;return full?h>innerHeight*.8:h>80&&h<innerHeight*.65},full); return shell.evaluate(e=>e.offsetHeight)};
 await page.setViewportSize({width:320,height:568});
 for(const m of ['collide','catalyst','measure','orders','cp','mech','equil','k','industry']){
  await route(m); await group.waitFor(); assert.equal(await group.count(),1); assert.equal(await page.locator('.app-deck-bar').count(),0);
  const stage=page.locator('.layout[data-app-workspace-manual]>.stage');const rect=await stage.boundingBox();
  const fits=()=>page.evaluate(()=>document.body.scrollWidth===document.documentElement.clientWidth);
  assert.equal(await fits(),true,m+' closed: no sideways page scroll');
  await controls.tap();const h=await state(m==='measure'||m==='orders');assert.ok(await panel().locator('.side .panel').count()>0);
  assert.equal(await fits(),true,m+' Controls: no sideways page scroll');
  await learn.tap();const lh=await state(false);assert.ok(await panel().locator('.panel.full').count()>0);
  assert.deepEqual(await stage.boundingBox(),rect);
  assert.equal(await fits(),true,m+' Learn: no sideways page scroll');
  if(m==='collide')assert.equal(await stage.locator('.playbar [aria-label="Experiment"]').count(),1);
  if(m==='k'){
   assert.equal(await stage.locator('[data-carousel-lab] [aria-label="Reaction"]').count(),1);
   assert.equal(await panel().locator('[data-carousel-lab] [aria-label="Measured species"]').count(),1);
   assert.equal(await panel().locator('.tscroll').first().evaluate(e=>e.scrollWidth>e.clientWidth),true);
  }
  await learn.tap()
  assert.equal(await learn.getAttribute('aria-expanded'),'false');
  console.log('PASS mode:',m,'Controls/Learn',h,lh,'stage stationary');
 }
 await page.setViewportSize({width:390,height:820});
 await route('orders');await controls.tap();await state(true);
 await shell.locator('button.ui-notch').press('Home');await state(false);
 await learn.tap();await state(false);await shell.locator('button.ui-notch').press('End');await state(true);
 await controls.tap();await state(false);
 await route('measure');await controls.tap();await state(true);
 await route('orders');await controls.tap();await state(false);
 await learn.tap();await state(true);
 console.log('PASS independent pane/mode memory, rates default full');
 const header=page.locator('button.app-mode-pill');await header.tap();
 const modeDialog=page.getByRole('dialog',{name:'Switch Kinetics Lab mode'});await modeDialog.waitFor();
 await modeDialog.getByRole('button',{name:/Collision/}).tap();await modeDialog.waitFor({state:'hidden'});await controls.waitFor();
 assert.equal(await controls.getAttribute('aria-expanded'),'false');
 console.log('PASS real native mode drawer opens while Learn is open and changes mode');
 await page.setViewportSize({width:320,height:568});await route('k');await learn.tap();await state(false);
 assert.equal(await page.evaluate(()=>document.body.scrollWidth > document.documentElement.clientWidth),false);
 console.log('PASS short portrait Learn and Carousel fit');
 await page.setViewportSize({width:667,height:375});await route('collide');await controls.tap();
 const initial=await state(false);
 const notch=await shell.locator('button.ui-notch').boundingBox();
 const cdp=await page.context().newCDPSession(page);
 const x=Math.round(notch.x+notch.width/2), y=Math.round(notch.y+notch.height/2);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let d=12;d<=84;d+=12)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-d}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.ok(await state(true) > initial);
 console.log('PASS short landscape touch expands the same drawer');
 await route('practice');await page.locator('.layout.practice').waitFor();assert.equal(await group.count(),0);
 await page.evaluate(()=>localStorage.setItem('arsenal-layout','"classic"'));await route('orders');await page.locator('.layout.kn-orders:not([hidden])>.side').waitFor({state:'attached'});assert.equal(await group.count(),0);
 const oldControls=page.getByRole('tab',{name:'Controls',exact:true});
 if(await oldControls.isVisible()){await oldControls.tap();await page.locator('.layout.kn-orders:not([hidden])>.side').waitFor();}
 await page.evaluate(()=>localStorage.setItem('arsenal-layout','"next"'));await page.setViewportSize({width:1280,height:800});await route('orders');await page.locator('.layout.kn-orders>.side').waitFor();assert.equal(await group.count(),0);
 console.log('PASS Practice/Classic/desktop legacy routes');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
