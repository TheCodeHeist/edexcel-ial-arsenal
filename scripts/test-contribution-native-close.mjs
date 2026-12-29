// Optional Playwright check against compiled local site; no form submission or external network.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ARSENAL_URL||'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
try{
 for(const [width,height,reduced] of [[320,667,false],[390,844,false],[390,844,true],[1280,900,false]]){
  const phone=width<600;
  const p=await browser.newPage({...phone?devices['iPhone 13']:{},viewport:{width,height},deviceScaleFactor:1,reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'});
  try{
   await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'/contribute/',{waitUntil:'domcontentloaded'});
   const card=p.locator('.contrib-card[href*="do=feedback"]');
   await card.scrollIntoViewIfNeeded();
   const rect=await card.boundingBox(), x=rect.x+rect.width/2,y=rect.y+rect.height/2;
   const dlg=p.locator('#contribution-dialog'),open=p.locator('#contribution-dialog:modal');
   const tap=()=>phone?p.touchscreen.tap(x,y):p.mouse.click(x,y);
   const assertReleased=()=>p.waitForFunction(()=>!document.querySelector('#contribution-dialog').open);
   await tap();await open.waitFor();
   assert.equal(await dlg.locator('[data-kinds] input:checked').inputValue(),'feedback');
   await p.waitForTimeout(450);
   await p.keyboard.press('Escape');
   if(phone){
    await assertReleased();
    const state=await dlg.evaluate(e=>({open:e.open,inert:e.inert,visual:e.hasAttribute('data-exit-visual'),hidden:e.getAttribute('aria-hidden'),pointer:getComputedStyle(e).pointerEvents}));
    if(!reduced)assert.deepEqual(state,{open:false,inert:true,visual:true,hidden:'true',pointer:'none'});
    await tap();await open.waitFor();
    await p.waitForTimeout(500);
    assert.equal(await dlg.evaluate(e=>e.open&&!e.inert&&!e.hasAttribute('data-exit-visual')&&!e.hasAttribute('aria-hidden')),true,'stale exit cannot close the reopened form');
    await p.keyboard.press('Escape');await assertReleased();
    await p.waitForTimeout(450);
    assert.equal(await dlg.evaluate(e=>!e.open&&!e.inert&&!e.hasAttribute('data-exit-visual')&&!e.hasAttribute('aria-hidden')),true);
   }else{
    await p.waitForFunction(()=>!document.querySelector('#contribution-dialog').open);
    assert.equal(await dlg.evaluate(e=>!e.hasAttribute('data-exit-visual')),true);
    assert.equal(await card.evaluate(e=>e===document.activeElement),true);
   }
   assert.deepEqual(errors,[]);
   console.log('PASS actual native Contribution close/reopen',width,height,reduced?'reduced':'normal');
  }finally{await p.close()}
 }
}finally{await browser.close()}
