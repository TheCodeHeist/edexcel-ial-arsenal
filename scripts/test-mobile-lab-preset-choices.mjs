// Usage: PLAYWRIGHT_MODULE=/path/to/playwright node scripts/test-mobile-lab-preset-choices.mjs http://127.0.0.1:4321
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const viewport={width:390,height:844};
async function context(theme,layout='next'){
 const ctx=await browser.newContext({...devices['iPhone 13'],viewport,screen:viewport,deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.addInitScript(({theme,layout})=>{
   localStorage.setItem('arsenal-layout',JSON.stringify(layout));
   localStorage.setItem('arsenal-mode',JSON.stringify(theme));
 },{theme,layout});
 return ctx;
}
const go=(p,path)=>p.goto(new URL(path,base).href,{waitUntil:'domcontentloaded'});
async function openControls(p){
 const launcher=p.locator('.ui-persistent-launcher:visible').filter({hasText:'Controls'});
 await launcher.tap();
 await p.waitForFunction(()=>{
   const s=document.querySelector('.ui-persistent.open');
   return s && !s.hasAttribute('data-moving');
 });
 const notch=p.locator('.ui-persistent.open .ui-notch');
 await notch.evaluate(n=>n.focus({preventScroll:true}));await p.keyboard.press('End');
 await p.waitForFunction(()=>{
   const s=document.querySelector('.ui-persistent.open');
   return s && !s.hasAttribute('data-moving')&&s.getBoundingClientRect().height>innerHeight*.7;
 });
}
async function testChoice(p,group,label,styled=true){
 const selected=group.locator(':scope > button.chip[aria-pressed="true"]:not([data-sim-toggle]):not(:disabled)').first();
 const alternative=group.locator(':scope > button.chip[aria-pressed="false"]:not([data-sim-toggle]):not(:disabled)').first();
 await alternative.waitFor();
 const old=await selected.count()?await selected.elementHandle():null;
 const target=await alternative.elementHandle();
 assert.ok(target,label+' has an available alternative');
 const audit=(e)=>e.evaluate(n=>{
   const swatch=document.createElement('span');
   swatch.style.color='var(--accent)';n.append(swatch);
   const accent=getComputedStyle(swatch).color;swatch.remove();
   const s=getComputedStyle(n);
   return {label:n.innerText.trim(),pressed:n.getAttribute('aria-pressed'),bg:s.backgroundColor,accent};
 });
 const off=await audit(target);assert.notEqual(off.bg,off.accent,label+' starts unhighlighted');
 await target.tap();
 await p.waitForFunction(({t,styled})=>{
   if(t.getAttribute('aria-pressed')!=='true')return false;
   if(!styled)return true;
   const swatch=document.createElement('span');
   swatch.style.color='var(--accent)';t.append(swatch);
   const accent=getComputedStyle(swatch).color;swatch.remove();
   return getComputedStyle(t).backgroundColor===accent;
 },{t:target,styled});
 const on=await audit(target);
 if(styled)assert.equal(on.bg,on.accent,label+' uses current theme accent');
 else assert.equal(on.bg,off.bg,label+' Classic appearance is unchanged');
 if(old){
   assert.equal((await audit(old)).pressed,'false');
   if(styled)assert.notEqual((await audit(old)).bg,on.accent,label+' previous choice is no longer highlighted');
 }
 console.log('PASS',label,on.label,on.bg,'accent',on.accent);
}
async function run(theme){
 const ctx=await context(theme);
 try{
   const p=await ctx.newPage();p.setDefaultTimeout(22000);
   const errors=[];p.on('pageerror',e=>errors.push(String(e)));
   await go(p,'/next/maths/mechanics-lab/#com');
   await testChoice(p,p.locator('main:not([hidden]) .stage .mc-presets[data-lab-presets]'),'CoM shape '+theme);
   await openControls(p);
   await testChoice(p,p.locator('.ui-persistent .mc-presets[data-lab-presets]'),'CoM pivot '+theme);
   await go(p,'/next/maths/stats-lab/#clt');await openControls(p);
   await testChoice(p,p.locator('.ui-persistent .st-presets[data-lab-presets]'),'CLT sample n '+theme);
   await go(p,'/next/chemistry/atoms-bonding-lab/#ie');
   await testChoice(p,p.locator('main:not([hidden]) .stage .playbar[data-lab-presets]'),'Ionisation dip '+theme);
   await go(p,'/next/chemistry/atoms-bonding-lab/#orbitals');await openControls(p);
   const orbital=p.locator('.ui-persistent .ab-quick[data-lab-presets]');
   await testChoice(p,orbital.filter({hasText:'Quick picks:'}),'Orbitals element '+theme);
   await testChoice(p,orbital.filter({hasText:'Charge:'}),'Orbitals charge '+theme);
   assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
}
try{
 for(const theme of ['light','dark'])await run(theme);
 const ctx=await context('light','classic');
 try{
   const p=await ctx.newPage();
   await go(p,'/maths/mechanics-lab/#com');
   await testChoice(p,p.locator('main:not([hidden]) .stage .mc-presets'),'CoM Classic',false);
 }finally{await ctx.close();}
}finally{await browser.close();}
