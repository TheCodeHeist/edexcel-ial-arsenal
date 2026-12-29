// ARSENAL_URL=http://localhost:4321 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-mobile-drawer-icons.mjs
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const base=process.env.ARSENAL_URL ?? 'http://localhost:4321';
const evidence=process.env.ARSENAL_EVIDENCE_DIR;
if(evidence)mkdirSync(evidence,{recursive:true});
const cases=[
 ['physics/fields-lab/#lorentz',['Controls']],
 ['chemistry/atoms-bonding-lab/#shapes',['Controls']],
 ['maths/decision-lab/#lp',['Controls']],
 ['maths/graph-lab/#2d',['Equations']],
 ['chemistry/kinetics-lab/#collide',['Controls','Learn']],
 ['physics/circuit-builder/#build',['Parts','Inspector']],
 ['chemistry/d-block-colour-bench/#explore',['Stock','Notebook']],
];
try{
 for(const [width,height,scheme] of [[320,568,'light'],[667,375,'dark']]){
  const ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  await ctx.addInitScript(scheme=>{
   localStorage.setItem('arsenal-layout','"next"');localStorage.setItem('arsenal-mode',JSON.stringify(scheme));
  },scheme);
  const page=await ctx.newPage();page.setDefaultTimeout(16000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [url,labels] of cases){
   await page.goto(base+'/'+url,{waitUntil:'domcontentloaded'});
   const single=labels.length===1;
   const rail=page.locator(single?'.ui-persistent-rail':'.group-rail');
   const buttons=labels.map(name=>rail.getByRole('button',{name,exact:true}));
   await rail.waitFor();
   let shapes=[];
   const box=await rail.boundingBox(); assert.ok(box.x>=0&&box.x+box.width<=width+.5);
   for(let i=0;i<buttons.length;i++){
    const button=buttons[i];assert.equal(await button.innerText(),labels[i]);
    const svg=button.locator('svg:visible');assert.equal(await svg.count(),1);
    assert.equal(await svg.getAttribute('aria-hidden'),'true');
    assert.equal(await svg.getAttribute('focusable'),'false');
    assert.equal((await svg.boundingBox()).width,18);
    shapes.push(await svg.locator('path').getAttribute('d'));
   }
   if(!single)assert.notEqual(shapes[0],shapes[1]);
   if(labels[0]==='Equations')assert.match(shapes[0],/^M6 4v8/);
   if(evidence)await rail.screenshot({path:path.join(evidence,scheme+'-'+width+'-'+url.split('/')[1]+'.png'),scale:'css'});
   await buttons[0].tap();
   assert.equal(await buttons[0].getAttribute('aria-expanded'),'true');
   if(single){
    assert.equal(await buttons[0].innerText(),labels[0]);
    assert.equal(await buttons[0].locator('svg:visible').count(),1);
    assert.deepEqual(await rail.boundingBox(),box);
    assert.equal((await buttons[0].boundingBox()).height,44);
    await buttons[0].tap();
    assert.equal(await buttons[0].getAttribute('aria-expanded'),'false');
    assert.equal(await buttons[0].innerText(),labels[0]);
    assert.equal(await buttons[0].locator('svg:visible').count(),1);
   }else{
    assert.equal(await buttons[0].locator('svg:visible').count(),1);
    await buttons[1].tap();
    assert.equal(await buttons[0].getAttribute('aria-expanded'),'false');
    assert.equal(await buttons[1].getAttribute('aria-expanded'),'true');
    assert.equal(await buttons[1].locator('svg:visible').count(),1);
    assert.deepEqual(await rail.boundingBox(),box);
    await buttons[1].tap();
    assert.equal(await buttons[1].getAttribute('aria-expanded'),'false');
   }
   console.log('PASS',width,height,url,labels.join(' / '),'one persistent icon/name each; reference active toggle');
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
 }
}finally{await browser.close();}
