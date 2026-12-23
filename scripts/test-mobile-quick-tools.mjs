// Run against a served build; install playwright locally (or set PLAYWRIGHT_MODULE).
// ARSENAL_URL=http://localhost:4321 node scripts/test-mobile-quick-tools.mjs
// Set ALL_TOOLS=1 for the complete shared-header sweep, ARSENAL_EVIDENCE_DIR for screenshots.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = process.env.ARSENAL_URL ?? 'http://localhost:4321';
const out = process.env.ARSENAL_EVIDENCE_DIR;
if (out) fs.mkdirSync(out, { recursive: true });
const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const cases=[
 ['chemistry/kinetics-lab','collide',390,844,'light','next',true],
 ['physics/particle-lab','detect',320,568,'dark','next',false],
 ['maths/stats-lab','dist',667,375,'light','next',false],
 ['chemistry/d-block-colour-bench','explore',390,844,'dark','classic',false],
 ['physics/circuit-builder','build',900,800,'light','next',false],
];
try{
for(const [route,hash,width,height,theme,layout,deep] of (process.env.ALL_TOOLS ? [
 ['chemistry/acid-base-lab','strength'],['chemistry/atoms-bonding-lab','shapes'],['chemistry/carbon-alchemy','lab'],['chemistry/d-block-colour-bench','explore'],
 ['chemistry/energetics-lab','calorimetry'],['chemistry/kinetics-lab','collide'],['physics/circuit-builder','build'],['physics/fields-lab','electric'],
 ['physics/particle-lab','detect'],['physics/projectile-lab','launch'],['physics/star-lab','life'],['physics/waves-lab','wave'],
 ['maths/decision-lab','lp'],['maths/graph-lab',''],['maths/mechanics-lab',''],['maths/stats-lab','dist']
].map(([route,hash],i)=>[route,hash,390,844,i%2?'dark':'light','next',false]) : cases)){
 const mobile=width<800;
 const ctx=await b.newContext({...(mobile?devices['iPhone 13']:{}),viewport:{width,height},deviceScaleFactor:1,reducedMotion:theme==='dark'?'reduce':'no-preference',colorScheme:theme,serviceWorkers:'block'});
 try{
 const p=await ctx.newPage(); p.setDefaultTimeout(14000);
 const logs=[];p.on('pageerror',e=>logs.push(String(e)));
 await ctx.addInitScript(([layout,theme])=>{localStorage.setItem('arsenal-layout',JSON.stringify(layout));localStorage.setItem('arsenal-mode',JSON.stringify(theme))},[layout,theme]);
 const prefix=layout==='next'?'/next/':'/';
 await p.goto(base+prefix+route+'/#'+hash,{waitUntil:'domcontentloaded',timeout:50000});
 if(!mobile){await p.locator('#lab-h').waitFor();assert.equal(await p.locator('.app-quick-tools, .app-more-btn').count(),0);console.log('PASS Desktop unaffected',route);continue}
 const trigger=p.locator('.app-more-btn');
 await trigger.waitFor();await p.evaluate(()=>document.fonts.ready);
 if(layout==='classic'){
   await trigger.tap();
   await p.getByRole('dialog',{name:'Tools and settings',exact:true}).waitFor();
   assert.equal(await p.locator('.app-quick-tools').count(),0);
   assert.equal(await p.locator('dialog[open] .ui-notch').count(),1);
   await p.keyboard.press('Escape');await p.locator('dialog[open]').waitFor({state:'hidden'});
   console.log('PASS Classic native sheet preserved',route);continue;
 }
 if(width===667){const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{left:44,right:44,bottom:21}})}
 const pop=p.locator('.app-quick-tools[data-open]');
 if(deep){
   await p.getByRole('button',{name:'Controls',exact:true}).first().tap();
   await p.locator('.group-shell[aria-hidden="false"]').waitFor();
   await p.waitForFunction(()=>{const e=document.querySelector('.group-shell');return e?.getBoundingClientRect().height>300&&!e.getAnimations().length;});
 }
 const state=deep ? await p.locator('.group-shell').boundingBox() : null;
 await trigger.tap();await pop.waitFor();
 await pop.evaluate(e=>Promise.allSettled(e.getAnimations().map(a=>a.finished)));
 const [r,a]=await Promise.all([pop.boundingBox(),trigger.boundingBox()]);
 assert.ok(r.y>=a.y+a.height+4&&r.y-(a.y+a.height)<=8,JSON.stringify({r,a}));assert.ok(Math.abs(r.x+r.width-a.x-a.width)<=2,JSON.stringify({r,a}));
 assert.ok(r.x>=(width===667?44:8)&&r.x+r.width<=width-(width===667?44:8)+1&&r.y+r.height<=height-8,JSON.stringify({r,a}));
 assert.ok(r.height<250,JSON.stringify(r));
 assert.equal(await pop.locator('.ui-grab').count(),0);assert.equal(await pop.getAttribute('data-sheet'),null);
 assert.ok(await pop.evaluate(e=>e.matches(':popover-open')&&getComputedStyle(e,'::backdrop').backgroundColor==='rgba(0, 0, 0, 0)'));
 for(const button of await pop.locator('.app-action-row,.kx-else-go').all())assert.ok((await button.boundingBox()).height>=44);
 assert.equal(await trigger.getAttribute('aria-expanded'),'true');
 if(theme==='dark')assert.equal(await pop.evaluate(e=>e.getAnimations().length),0);
 if (out) await p.screenshot({path:out+'/'+route.split('/')[1]+'-'+width+'.png'});
 await p.keyboard.press('Escape');await pop.waitFor({state:'hidden'});assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert.equal(await trigger.evaluate(e=>e===document.activeElement),true);
 await trigger.tap();await pop.waitFor();
 await p.touchscreen.tap(20,Math.min(height-10,r.y+r.height+16));await pop.waitFor({state:'hidden'});
 if(state)assert.deepEqual(await p.locator('.group-shell').boundingBox(),state);
 await trigger.tap();await pop.waitFor();await trigger.tap();await pop.waitFor({state:'hidden'});
 if(deep){
   const actions=[
     [/^Quick Search/,()=>p.getByRole('dialog',{name:'Search and control centre',exact:true})],
     [/^Formula & Data Booklet/,()=>p.getByRole('dialog',{name:'Edexcel IAL Formula and Data Booklet',exact:true})],
     [/^Settings & Themes/,()=>p.locator('.perf-pop[data-open]').first()],
   ];
   for(const [name,target] of actions){
     await trigger.tap();await pop.getByRole('button',{name}).tap();await pop.waitFor({state:'hidden'});
     await target().waitFor();
     console.log('PASS action',String(name));
     await p.keyboard.press('Escape');
     await target().waitFor({state:'hidden'});
   }
   await trigger.tap();await pop.getByRole('button',{name:'Copy this for Claude, ChatGPT or Gemini'}).tap();
   const copy=p.locator('.kx-else-card[data-open]');
   await copy.waitFor();await p.keyboard.press('Escape');await copy.waitFor({state:'detached'});assert.ok(await pop.isVisible());console.log('PASS nested copy Escape',await p.evaluate(()=>document.activeElement?.className));
   await p.keyboard.press('Escape');
   // Focus returns to the copy button, whose shared tooltip can consume Escape first.
   if(await pop.isVisible()) await p.keyboard.press('Escape');
   await pop.waitFor({state:'hidden'});
   await trigger.tap();await pop.getByRole('button',{name:/^Ask Kernel AI/}).tap();await pop.waitFor({state:'hidden'});
   await p.locator('#kernel-panel.open').waitFor();const closeKernel=p.locator('#kernel-panel .kx-head button[aria-label="Close Kernel"]');await closeKernel.waitFor();
   assert.ok(await closeKernel.evaluate(e=>e===document.activeElement));await closeKernel.tap();await p.locator('#kernel-panel.open').waitFor({state:'hidden'});
   await p.waitForFunction(()=>document.querySelector('.app-more-btn')===document.activeElement);console.log('PASS Kernel focus return');
   await trigger.tap();await pop.waitFor();
   await p.locator('.app-mode-pill').tap();await pop.waitFor({state:'hidden'});
   const modes=p.getByRole('dialog',{name:/Switch .* mode/});
   await modes.waitFor();await p.keyboard.press('Escape');await modes.waitFor({state:'hidden'});
   console.log('PASS one-tap Quick Tools to Modes handoff');

 }
 assert.deepEqual(logs,[]);
 console.log('PASS Popover',route,width,height,theme,JSON.stringify({r,a,state,logs}));
 }finally{await ctx.close()}
}
}finally{await b.close()}
