// ARSENAL_URL=http://localhost:4391 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-mobile-quick-tools-default.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const base=process.env.ARSENAL_URL || 'http://localhost:4391';
const variants=[
  {path:'/chemistry/kinetics-lab/#collide', layout:'next', mobile:true, shell:false, full:true},
  {path:'/next/chemistry/d-block-colour-bench/#explore', layout:'next', mobile:true, shell:true, full:true},
  {path:'/next/physics/circuit-builder/#build', layout:'next', mobile:true, shell:true, full:true},
  {path:'/chemistry/kinetics-lab/#collide', layout:'classic', mobile:true, shell:false, full:false},
  {path:'/chemistry/d-block-colour-bench/#explore', layout:'classic', mobile:true, shell:false, full:false},
  {path:'/next/physics/circuit-builder/#build', layout:'next', mobile:false, shell:true, full:false},
];
try{
 for(const v of variants){
   const p=await browser.newPage({...devices[v.mobile?'iPhone 13':'Desktop Chrome'],reducedMotion:'reduce',serviceWorkers:'block'});
   p.setDefaultTimeout(20000);
   await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
   await p.addInitScript(l=>localStorage.setItem('arsenal-layout',JSON.stringify(l)),v.layout);
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+v.path,{waitUntil:'domcontentloaded'});
   const trigger=p.locator('.app-more-btn');
   if(v.mobile) await p.locator('header.top h1').first().waitFor();
   else await p.getByRole('tablist',{name:'Mode',exact:true}).first().waitFor();
   assert.equal(await p.locator('html').getAttribute('data-ui')==='flat',v.shell);
   if(!v.mobile){
     assert.ok(!await trigger.isVisible());
     assert.equal(await p.getByRole('dialog',{name:'Tools and settings'}).count(),0);
   }else{
     const dialog=p.getByRole('dialog',{name:'Tools and settings'});
     const box=dialog.locator('.ui-dialog-box');
     const proportion=async()=>box.evaluate(el=>(innerHeight-el.getBoundingClientRect().top)/innerHeight);
     async function verifyStop(expected){
       await dialog.waitFor();
       await p.waitForFunction(expected=>{
         const el=document.querySelector('dialog[open][aria-label="Tools and settings"] .ui-dialog-box');
         if(!el)return false;
         return Math.abs((innerHeight-el.getBoundingClientRect().top)/innerHeight-expected)<.03;
       },expected);
       assert.ok(Math.abs(await proportion()-expected)<.03);
       assert.ok(await dialog.evaluate(el=>el.matches(':modal')));
     }
     await trigger.press('Enter');
     await verifyStop(v.full ? .94 : .5);
     if(v.full){
       const notch=dialog.getByRole('button',{name:/make this panel taller or shorter/i});
       await notch.press('Home');
       await verifyStop(.5);
       await notch.press('Escape');
       await dialog.waitFor({state:'hidden'});
       assert.ok(await trigger.evaluate(el=>document.activeElement===el));
       await trigger.press('Enter');
       await verifyStop(.5);
       await p.reload({waitUntil:'domcontentloaded'});
       await trigger.press('Enter');
       await verifyStop(.94);
       await dialog.getByRole('button',{name:/Quick Search/}).tap();
       const search=p.getByRole('dialog',{name:'Search and control centre'});
       await search.waitFor();
       assert.equal(await p.locator('dialog[open]').count(),1);
       const input=search.getByPlaceholder('Search, or type what you want to do…');
       await input.fill('rates');
       assert.equal(await input.inputValue(),'rates');
     }else{
       await box.press('Escape');
       await dialog.waitFor({state:'hidden'});
     }
   }
   assert.deepEqual(errors,[]);console.log('PASS',v.path,v.layout,v.mobile?'phone':'desktop',v.full?'first open full, manual compact retained and Search handoff':'legacy unchanged');await p.close();
 }
}finally{await browser.close();}
