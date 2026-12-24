import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url=process.env.CARBON_URL||'http://127.0.0.1:4330/next/chemistry/carbon-alchemy/';
const origin=new URL(url).origin;
const output=process.env.OUT||'/tmp/carbon-profile.json';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']});
const result={url,rate:4,samples:[]};
try{
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const p=await context.newPage();
 await p.addInitScript(()=>{
   localStorage.setItem('arsenal-layout',JSON.stringify('next'));
   window.__longTasks=[];
   try {new PerformanceObserver(list=>window.__longTasks.push(...list.getEntries().map(e=>({duration:e.duration,startTime:e.startTime})))).observe({type:'longtask',buffered:true})}catch{}
 });
 await p.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===origin&&!u.pathname.startsWith('/_vercel/')?r.continue():r.abort()});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const cdp=await context.newCDPSession(p);await cdp.send('Performance.enable');await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
 const durationNames=['ScriptDuration','TaskDuration','LayoutDuration','RecalcStyleDuration'];
 function delta(a,b){return Object.fromEntries([...durationNames,'LayoutCount','RecalcStyleCount'].map(n=>[n,Math.round(((b[n]||0)-(a[n]||0))*(n.endsWith('Duration')?1000:1)*10)/10]))}
 const counts=()=>p.evaluate(()=>{
  const codex=document.querySelector('.rxgrid2')?.closest('main');
  const all=[...document.querySelectorAll('*')];
  return {elements:all.length,hidden:all.filter(e=>!!e.closest('[hidden]')).length,svg:document.querySelectorAll('svg').length,rxCards:document.querySelectorAll('.rxc').length,codexElements:codex?.querySelectorAll('*').length||0,codexSvg:codex?.querySelectorAll('svg').length||0,flows:document.querySelectorAll('.flow').length,inventory:document.querySelectorAll('.inv-grid .cc').length,tests:document.querySelectorAll('.tcx').length,visibleAnim:document.getAnimations().filter(a=>a.playState==='running').length};
 });
 async function sample(name,action,settle=300) {
   const a=await metrics();const before=await p.evaluate(()=>({time:performance.now(),tasks:window.__longTasks?.length||0}));const start=performance.now();
   await action();const ready=Math.round(performance.now()-start);
   await p.waitForTimeout(settle);const b=await metrics();
   const longs=await p.evaluate(({time,tasks})=>(window.__longTasks||[]).slice(tasks).filter(e=>e.startTime>=time),before);
   const data={name,readyMs:ready,...delta(a,b),longTasks:longs.length,longTaskMs:Math.round(longs.reduce((s,t)=>s+t.duration,0)),...await counts()};
   result.samples.push(data);console.log(JSON.stringify(data));
 }
 const start=performance.now(),a=await metrics();
 await p.goto(url,{waitUntil:'domcontentloaded'});
 const tab=p.getByRole('tablist',{name:'Mode'});await tab.getByRole('tab',{name:'Lab',exact:true}).waitFor();
 await p.locator('.vessel').first().waitFor();
 const ready=Math.round(performance.now()-start);
 await p.waitForTimeout(500);const b=await metrics();
 const startup={name:'coldLab',readyMs:ready,...delta(a,b),...await counts(),longTasks:await p.evaluate(()=>window.__longTasks.length),longTaskMs:await p.evaluate(()=>Math.round(window.__longTasks.reduce((n,t)=>n+t.duration,0)))};
 result.samples.push(startup);console.log(JSON.stringify(startup));
 await sample('labIdle3s',async()=>{},3000);
 await sample('openCodex',async()=>{await tab.getByRole('tab',{name:'Codex',exact:true}).click();await p.locator('.rxgrid2').waitFor({state:'visible'});},800);
 const search=p.getByRole('searchbox',{name:'Search reactions'});
 const field=await search.count()?search:p.getByRole('textbox',{name:'Search reactions'});
 await sample('filterEthanol',async()=>{await field.fill('ethanol');await p.waitForFunction(()=>document.querySelector('.rcount')&&!document.querySelector('.rcount').textContent.startsWith('0 of'));},550);
 await sample('clearFilter',async()=>{await field.fill('');await p.waitForFunction(()=>document.querySelector('.rcount')?.textContent.match(/(\d+) of \1 reactions/));},800);
 await sample('flowcharts',async()=>{await p.getByRole('button',{name:'Flowchart',exact:true}).click();await p.locator('.flows').waitFor({state:'visible'});},800);
 await sample('cardsAgain',async()=>{await p.getByRole('button',{name:'Cards',exact:true}).click();await p.locator('.rxgrid2').waitFor({state:'visible'});},800);
 await sample('labAgain',async()=>{await tab.getByRole('tab',{name:'Lab',exact:true}).click();await p.locator('.vessel').first().waitFor();},500);
 await sample('openCompounds',async()=>{await p.locator('.group-rail button,.dock button').filter({hasText:'Compounds'}).click();await p.locator('.inv-grid:visible').waitFor({state:'visible'});},500);
 const openGrid=p.locator('.inv-grid:visible');
 if(await openGrid.count()){
  await sample('freePlay',async()=>{await p.getByRole('button',{name:'Free play: off',exact:true}).click();await p.getByRole('button',{name:'Free play: on',exact:true}).waitFor();},800);
  if(await p.locator('.group-rail').count()) {
    await p.locator('.group-rail button[aria-expanded="true"]').click();
  } else {
    await p.keyboard.press('Escape');
  }
  await p.waitForTimeout(700);
 }
 // Direct route is used for both versions, avoiding a still-moving drawer.
 await sample('identifyFirst',async()=>{await p.goto(url+'#identify');await p.getByRole('button',{name:'New unknown',exact:true}).waitFor();},500);
 await sample('identifyNext',async()=>{await p.getByRole('button',{name:'New unknown',exact:true}).click();},500);
 result.errors=errors;assert.deepEqual(errors,[]);
}finally{await writeFile(output,JSON.stringify(result,null,2));await browser.close()}
