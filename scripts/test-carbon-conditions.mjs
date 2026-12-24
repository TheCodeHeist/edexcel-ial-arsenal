import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const candidate = process.env.CARBON_URL || 'http://127.0.0.1:4332/next/chemistry/carbon-alchemy/';
const baseline = process.env.CARBON_BASELINE || 'http://127.0.0.1:4330/next/chemistry/carbon-alchemy/';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']});
async function open(viewport, url, layout='next') {
  const context=await browser.newContext({viewport,hasTouch:viewport.width<800,isMobile:viewport.width<800,reducedMotion:'reduce'});
  const page=await context.newPage();
  await page.addInitScript(layout=>localStorage.setItem('arsenal-layout',JSON.stringify(layout)),layout);
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin&&!r.request().url().includes('/_vercel/')?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.getByRole('tablist',{name:'Mode'}).waitFor();
  await page.locator('.stage2:visible .bench').waitFor();
  return {context,page,errors};
}
async function assertPhone(viewport) {
  const {context,page:p,errors}=await open(viewport,candidate);
  const rail=p.locator('.carbon-dock .group-rail');
  await rail.waitFor();
  for(const mode of ['Lab','Synthesis']) {
    await p.getByRole('tablist',{name:'Mode'}).getByRole('tab',{name:mode,exact:true}).tap();
    const bench=p.locator('.stage2:visible .bench');
    const catalyst=bench.getByRole('group',{name:'Catalyst',exact:true});
    const none=catalyst.getByRole('button',{name:'None'});
    const options=catalyst.locator('button');
    assert(await options.count()>1);
    await options.nth(1).tap();assert.equal(await options.nth(1).getAttribute('aria-pressed'),'true');
    assert.equal(await none.getAttribute('aria-pressed'),'false');
    if(await options.count()>2){await options.nth(2).tap();assert.equal(await options.nth(1).getAttribute('aria-pressed'),'false');assert.equal(await options.nth(2).getAttribute('aria-pressed'),'true');await options.nth(2).tap();}
    else await options.nth(1).tap();
    assert.equal(await none.getAttribute('aria-pressed'),'true');
    const uv=bench.getByRole('button',{name:'UV light'}),dry=bench.getByRole('button',{name:'Dry (anhydrous)'}),reset=bench.getByRole('button',{name:'Reset conditions'});
    await uv.tap();await dry.tap();assert.equal(await uv.getAttribute('aria-pressed'),'true');assert.equal(await dry.getAttribute('aria-pressed'),'true');
    const resetBox=await reset.boundingBox(),rowBox=await reset.locator('..').boundingBox();
    assert(Math.abs(resetBox.x+resetBox.width/2-(rowBox.x+rowBox.width/2))<=2,'reset button centered');
    await reset.tap();assert.equal(await uv.getAttribute('aria-pressed'),'false');assert.equal(await dry.getAttribute('aria-pressed'),'false');
    assert(await reset.isDisabled());
    await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForTimeout(150);
    const bounds=await rail.evaluate(el=>{const canvas=el.closest('.canvas'),r=el.getBoundingClientRect();return {overflow:getComputedStyle(canvas).overflow,canvasBottom:canvas.getBoundingClientRect().bottom,railBottom:r.bottom,hit:[...el.querySelectorAll('button')].every(b=>{const q=b.getBoundingClientRect(),hit=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return b.contains(hit);})};});
    assert.equal(bounds.overflow,'visible');assert(bounds.canvasBottom>=bounds.railBottom-1);assert(bounds.hit,'rail tap targets survive bottom scroll');
    const compounds=rail.getByRole('button',{name:'Compounds'});await compounds.tap();assert.equal(await compounds.getAttribute('aria-expanded'),'true');await compounds.tap();assert.equal(await compounds.getAttribute('aria-expanded'),'false');
    await p.evaluate(()=>window.scrollTo(0,0));
  }
  assert.deepEqual(errors,[]);await context.close();console.log('PASS condition toggles, centered Reset, bottom scroll and both benches',viewport);
}
try{
  await assertPhone({width:390,height:844});
  await assertPhone({width:667,height:375});
  for(const target of [{viewport:{width:1280,height:900},layout:'next'},{viewport:{width:390,height:844},layout:'classic'}]){
    const path=target.layout==='classic'?'/chemistry/carbon-alchemy/':'/next/chemistry/carbon-alchemy/';
    const old=await open(target.viewport,new URL(path,baseline).href,target.layout);
    const next=await open(target.viewport,new URL(path,candidate).href,target.layout);
    for(const test of [old,next]){
      assert.equal(await test.page.locator('.carbon-dock').count(),0);
      const uv=test.page.locator('.stage2:visible .bench').getByRole('button',{name:'UV light'});
      await uv.click();assert.equal(await uv.getAttribute('aria-pressed'),'true');await uv.click();
      assert.equal(await uv.getAttribute('aria-pressed'),'false');
      assert.deepEqual(test.errors,[]);
    }
    if(target.layout==='classic'){assert.equal(await old.page.locator('nav.dock button').count(),await next.page.locator('nav.dock button').count());assert.equal(await old.page.locator('nav.dock button').first().innerText(),await next.page.locator('nav.dock button').first().innerText());}
    await old.context.close();await next.context.close();console.log('PASS unchanged legacy drawer scope and condition interaction',target);
  }
}finally{await browser.close();}
