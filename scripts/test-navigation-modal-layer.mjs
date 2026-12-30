// Actual phone entry point: the persistent navigation morph is a native modal
// only during editing, without replacing its mounted rail.
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chrome
// node scripts/test-navigation-modal-layer.mjs http://127.0.0.1:4321
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||process.env.ARSENAL_URL||'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const prefs=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('arsenal-navigation-dock-v1')));
async function open(page){
  await page.locator('.perf-wrap .perf-btn').tap();
  await page.locator('.perf-pop:popover-open').waitFor();
  await page.getByRole('button',{name:'Edit bottom navigation bar'}).tap();
  const layer=page.locator('dialog.ui-dialog-layer[open]');
  await layer.waitFor();await page.locator('.nav-dock.edit-ready').waitFor();
  assert.equal(await page.locator('.perf-pop:popover-open').count(),0);
  assert.equal(await layer.evaluate(e=>e.matches(':modal')),true);
  assert.equal(await page.locator('html.ui-locked').count(),1);
  assert.equal(await page.evaluate(()=>document.querySelector('[data-nav-dock]')===window.__rail),true);
  assert.equal(await layer.locator('[data-nav-dock]').count(),1);
  return layer;
}
async function closed(page){
  await page.locator('dialog.ui-dialog-layer[open]').waitFor({state:'hidden'});
  assert.equal(await page.locator('html.ui-locked').count(),0);
  assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('.perf-wrap .perf-btn')),true);
  await page.locator('dialog.ui-dialog-layer[data-exit-visual]').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>document.querySelector('[data-nav-dock]')===window.__rail),true);
  assert.equal(await page.locator('dialog.ui-dialog-layer [data-nav-dock]').count(),0);
}
try{
 for(const [width,height,scheme,reduced] of [[320,568,'light','no-preference'],[390,844,'dark','no-preference'],[667,375,'light','reduce']]){
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,colorScheme:scheme,reducedMotion:reduced});
  page.setDefaultTimeout(20000);
  await page.addInitScript(()=>localStorage.setItem('arsenal-navigation-dock-v1',JSON.stringify({pages:[['home','papers','tools'],['search','booklet']],page:0,display:'both',dots:true})));
  // Do not involve external AI, videos, or exam-file requests in a dock test.
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('[data-nav-dock]:visible').waitFor();
  await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-nav-boot'));
  await page.evaluate(()=>{window.__rail=document.querySelector('[data-nav-dock]')});
  const normal=await page.locator('[data-nav-dock] .nav-rail-viewport').boundingBox();
  let layer=await open(page);
  assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.trim()),'Done');
  // The browser owns inert background and focus trapping, not feature selectors.
  assert.equal(await page.evaluate(()=>{document.querySelector('.bar-brand')?.focus();return document.activeElement?.closest('dialog')?.classList.contains('ui-dialog-layer')}),true);
  for(let i=0;i<14;i++){await page.keyboard.press('Tab'); assert.equal(await page.evaluate(()=>document.activeElement?.closest('dialog')?.classList.contains('ui-dialog-layer')),true);}
  await page.keyboard.press('Escape');await closed(page);
  const after=await page.locator('[data-nav-dock] .nav-rail-viewport').boundingBox();
  assert.ok(Math.abs(normal.x-after.x)<1&&Math.abs(normal.y-after.y)<1&&Math.abs(normal.width-after.width)<1,'unmodified settled dock dimensions');
  layer=await open(page);
  await layer.getByRole('button',{name:'Text',exact:true}).tap();assert.equal((await prefs(page)).display,'text');
  const before=(await prefs(page)).pages[0];
  // Hold and drag one actual shortcut to another; the ghost is inside the
  // native top layer, takes the shared drag layer, and the same model reorders.
  const slots=layer.locator('.nav-slot.edit-slot:not(.add-slot)');
  const start=await slots.nth(0).boundingBox(),target=await slots.nth(1).boundingBox();
  assert.ok(start&&target);
  const client=await page.context().newCDPSession(page),x=start.x+start.width/2,y=start.y+start.height/2,tx=target.x+target.width/2,ty=target.y+target.height/2;
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await wait(300);const ghost=layer.locator('.nav-ghost:visible');await ghost.waitFor();
  assert.equal(await ghost.evaluate(e=>getComputedStyle(e).zIndex),await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--z-top').trim()));
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:tx,y:ty}]});
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await client.detach();await wait(150);
  assert.notDeepEqual((await prefs(page)).pages[0],before);
  assert.equal(await ghost.count(),0);
  await layer.getByRole('button',{name:'Edit pages',exact:true}).tap();await layer.getByRole('button',{name:/Edit page 2:/}).tap();
  assert.equal((await prefs(page)).page,1);
  await layer.getByRole('button',{name:'Done',exact:true}).tap();await closed(page);
  // Native backdrop dismissal may not activate anything underneath.
  layer=await open(page);
  const outside=await layer.evaluate(e=>{for(let y=130;y<innerHeight-80;y+=10)for(const x of [2,innerWidth-2])if(document.elementFromPoint(x,y)===e)return {x,y};return null});
  assert.ok(outside,'actual native scrim target');
  await page.touchscreen.tap(outside.x,outside.y);await closed(page);
  assert.equal(await page.locator('.perf-pop:popover-open').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS native navigation edit layer',width,height,scheme,reduced,'same node, focus containment/return, keyboard/outside/Done, drag ghost, page edit, safe exit');
  await page.close();
 }
 const desktop=await browser.newPage({viewport:{width:1440,height:900}});
 await desktop.goto(base+'/',{waitUntil:'domcontentloaded'});
 assert.equal(await desktop.locator('[data-nav-dock]:visible').count(),0);
 assert.equal(await desktop.locator('dialog.ui-dialog-layer[open]').count(),0);
 console.log('PASS desktop remains unchanged');
}finally{await browser.close()}
