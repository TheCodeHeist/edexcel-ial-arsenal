// Run against a local Astro dev server; uses a standalone generic fixture,
// not the navigation dock or any particular route.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ARSENAL_URL||'http://127.0.0.1:4328';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
try {
 for(const [width,height,motion] of [[390,844,'no-preference'],[1280,800,'reduce']]){
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width,height},reducedMotion:motion});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const path=base+'/__dialog-layer-fixture';
  await page.route(path,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Persistent layer test</title><body><script type="module" src="/scripts/fixtures/dialog-layer.ts"></script></body></html>'}));
  await page.goto(path);const surface=page.locator('#persistent-surface'), layer=page.locator('.ui-dialog-layer');
  await surface.waitFor();await page.evaluate(()=>{window.__surface=document.querySelector('#persistent-surface');});
  const action=page.getByRole('button',{name:'Page action'}),surfaceAction=page.getByRole('button',{name:'Surface action'});
  const inModal=()=>page.evaluate(()=>document.querySelector('.ui-dialog-layer').matches(':modal'));
  async function open(name){await page.getByRole('button',{name,exact:true}).click();await layer.locator('#persistent-surface').waitFor();await page.waitForFunction(()=>document.activeElement?.textContent==='Done');assert.equal(await inModal(),true);assert.equal(await page.locator('html.ui-locked').count(),1);}
  async function closed(){await layer.locator('#persistent-surface').waitFor({state:'detached'});assert.equal(await inModal(),false);assert.equal(await page.locator('html.ui-locked').count(),0);assert.equal(await page.evaluate(()=>window.__surface===document.querySelector('#persistent-surface')),true);}
  await surfaceAction.click();assert.equal(await page.getByLabel('Surface count').textContent(),'1');
  await open('Open from page');
  await page.evaluate(()=>document.querySelector('body > button:nth-of-type(2)').focus());
  assert.equal(await page.evaluate(()=>document.activeElement.closest('.ui-dialog-layer')!==null),true);
  await page.keyboard.press('Escape');await closed();assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Open from page');
  await open('Open from surface');await layer.getByRole('button',{name:'Done'}).click();await closed();
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Open from surface');
  await open('Open from page');
  await layer.getByRole('button',{name:'Open second dialog'}).click();
  await page.getByRole('dialog',{name:'Second dialog'}).waitFor();
  await page.getByRole('button',{name:'Close second dialog'}).click();
  await page.getByRole('dialog',{name:'Second dialog'}).waitFor({state:'hidden'});
  assert.equal(await inModal(),true);assert.equal(await page.locator('html.ui-locked').count(),1);
  // A click targeted at the scrim closes the layer, not the same underlying button.
  const point=await action.boundingBox();assert.ok(point);
  await page.mouse.click(point.x+point.width/2,point.y+point.height/2);
  assert.equal(await page.getByLabel('Page count').textContent(),'0');
  await layer.locator('#persistent-surface').waitFor({state:'detached'});
  await action.click();assert.equal(await page.getByLabel('Page count').textContent(),'1');
  // Rapid reopen while the old modal paints its inert exit.
  await open('Open from page');await layer.getByRole('button',{name:'Done'}).click();
  await page.locator('.ui-dialog-layer[open]').waitFor({state:'hidden'});
  await open('Open from page');await page.keyboard.press('Escape');await closed();
  // Dismissibility and unmount both use the same reusable lifecycle.
  await page.getByRole('button',{name:'Toggle dismissal'}).click();await open('Open from page');
  await page.keyboard.press('Escape');assert.equal(await inModal(),true);
  await page.keyboard.press('F2');await layer.waitFor({state:'detached'});assert.equal(await page.locator('html.ui-locked').count(),0);
  await action.click();assert.equal(await page.getByLabel('Page count').textContent(),'2');
  assert.deepEqual(errors,[]);
  console.log('PASS reusable Dialog.Layer',width,height,motion,'native focus, persistent state, nested lock, no click-through, rapid reopen, unmount');
  await page.close();
 }
}finally{await browser.close()}
