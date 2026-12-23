import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin=new URL(process.env.ARSENAL_URL||'http://127.0.0.1:4321').origin;
const shots=process.env.ARSENAL_EVIDENCE_DIR;
if(shots)mkdirSync(shots,{recursive:true});
const cases=[
 ['kinetics-kc','chemistry/kinetics-lab/#k','Reaction','Kc'],
 ['kinetics-kp','chemistry/kinetics-lab/#k','Reaction','Kp'],
 ['energetics-heat','chemistry/energetics-lab/#calorimetry','Choose a reaction'],
 ['acid-strength','chemistry/acid-base-lab/#strength','Choose an acid, base or water'],
 ['particle-accelerator','physics/particle-lab/#accel','Machine'],
 ['graph-tools','maths/graph-lab/#2d','Graph canvas tools'],
];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl']});
async function start({w=390,h=844,theme='light',next=true,desktop=false,rtl=false}={}){
 const p=await browser.newPage({...(desktop?{}:devices['iPhone 13']),viewport:{width:w,height:h},screen:{width:w,height:h},colorScheme:theme,reducedMotion:'reduce',serviceWorkers:'block'});
 p.setDefaultTimeout(13000);
 p.setDefaultNavigationTimeout(45000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await p.addInitScript(({next,theme,rtl})=>{
   localStorage.setItem('arsenal-layout',JSON.stringify(next?'next':'classic'));
   localStorage.setItem('arsenal-mode',JSON.stringify(theme));
   if(rtl)document.addEventListener('DOMContentLoaded',()=>{document.documentElement.dir='rtl';},{once:true});
 },{next,theme,rtl});
 return {p,errors};
}
const url=(route,next=true)=>origin+(next?'/next/':'/')+route;
const strip=(p,label)=>p.locator(`.car-list[aria-label=${JSON.stringify(label)}]:visible`).first();
const physicallyHits=loc=>loc.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
async function measure(list){
 return list.evaluate(el=>{
   const track=el.parentElement, tr=track.getBoundingClientRect(), lr=el.getBoundingClientRect(), s=getComputedStyle(el);
   const c=document.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d');
   ctx.globalCompositeOperation='destination-over';
   for(let n=el;n;n=n.parentElement){
    ctx.fillStyle=getComputedStyle(n).backgroundColor;ctx.fillRect(0,0,1,1);
    if(ctx.getImageData(0,0,1,1).data[3]===255)break;
   }
   const background=[...ctx.getImageData(0,0,1,1).data];
   const rgb=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
   const arrows=[...track.querySelectorAll('.car-arrow')].map(a=>{
    const b=a.getBoundingClientRect(), aa=getComputedStyle(a), pp=getComputedStyle(a,'::before');
    return {vis:aa.visibility==='visible'&&aa.pointerEvents!=='none',hit:a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),x:b.x,y:b.y,w:b.width,h:b.height,paintWidth:pp.width,paintHeight:pp.height,paint:rgb(pp.backgroundColor),gradient:pp.backgroundImage,border:aa.borderTopWidth,radius:aa.borderRadius,shadow:aa.boxShadow,color:rgb(aa.color),tab:a.tabIndex,label:a.getAttribute('aria-label')};
   });
   return {arrows,background,mask:s.maskImage,scrollbar:s.scrollbarWidth,max:el.scrollWidth-el.clientWidth,left:el.scrollLeft,h:tr.height,right:tr.right,rtl:s.direction==='rtl',scrollport:[lr.x,lr.y,lr.right,lr.height],geometry:[lr.x,lr.width,lr.height,el.scrollWidth,s.paddingInlineStart,s.paddingInlineEnd]};
 });
}
async function state(p,list,label,expected){
 await p.waitForFunction(({label,expected})=>{
  const l=[...document.querySelectorAll('.car-list')].find(e=>e.getAttribute('aria-label')===label&&e.clientWidth);
  return l&&[l.parentElement.hasAttribute('data-prev'),l.parentElement.hasAttribute('data-next')].every((x,i)=>x===expected[i]);
 },{label,expected});
 const d=await measure(list);
 assert.equal(d.mask,'none');assert.equal(d.scrollbar,'none');assert.deepEqual(d.arrows.map(a=>a.vis),expected);
 for(const [i,a] of d.arrows.entries()){
  assert.equal(a.w,44);assert.equal(a.paintWidth,'24px');
  if(a.vis){
   const [left,top,right,height]=d.scrollport, alignsLeft=(i===0)!==d.rtl;
   const near=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<.1,`${message}: ${actual} vs ${expected}`);
   near(a.y,top,'arrow top meets the scrollport');near(a.h,height,'arrow ends at the scrollport bottom');
   near(parseFloat(a.paintHeight),height,'paint covers the whole scrollport height');
   near(a.x+(alignsLeft?0:a.w),alignsLeft?left:right,'paint reaches the outside scrollport edge');
  }
  assert.equal(a.gradient,'none');assert.equal(a.radius,'0px');assert.equal(a.border,'0px');assert.equal(a.shadow,'none');
  assert.equal(a.tab,-1);assert.match(a.label,i===0?/^Earlier /:/^Later /);
  if(a.vis){assert.deepEqual(a.paint,d.background,'paint should match the solid stage or panel');assert.notDeepEqual(a.color,a.paint);}
  else assert.equal(a.hit,false);
 }
 return d;
}
async function active([slug,route,label,constant],options={}){
 const {p,errors}=await start(options);
 try{
  assert.equal((await p.goto(url(route),{waitUntil:'domcontentloaded'})).status(),200);
  const l=strip(p,label), t=l.locator('..');await l.waitFor({timeout:30000});
  if(constant){const button=p.getByRole('button',{name:constant,exact:true});await button.tap();assert.equal(await button.getAttribute('aria-pressed'),'true');}
  await t.scrollIntoViewIfNeeded();await p.evaluate(()=>document.fonts.ready);
  const first=l.locator(':scope>*').first(),last=l.locator(':scope>*').last();
  const overflow=(await measure(l)).max>2;assert.equal(overflow,!options.fit,slug+' overflow expectation');
  const a=await state(p,l,label,[false,overflow]);
  assert.ok(a.right<=(options.w||390)+1);
  if(!overflow){assert.ok(await physicallyHits(first));assert.ok(await physicallyHits(last));}
  const save=async name=>{if(shots)await t.screenshot({path:join(shots,`candidate-${options.theme||'light'}-${slug}-${options.w||390}${options.rtl?'-rtl':''}-${name}.png`),scale:'css'});};
  await save('start');
  if(overflow){
   assert.ok(await physicallyHits(first));
   const tapPage=async forward=>{
    const b=t.getByRole('button',{name:forward?/^Later /:/^Earlier /});
    const r=await b.boundingBox(), before=await l.evaluate(e=>Math.abs(e.scrollLeft));
    await p.touchscreen.tap(r.x+(forward!==!!options.rtl?7:37),r.y+r.height/2);
    await l.evaluate((e,{before,forward})=>new Promise((resolve,reject)=>{
     const started=performance.now();
     const check=()=>((Math.abs(e.scrollLeft)-before)*(forward?1:-1)>2)?resolve():performance.now()-started>2500?reject(new Error('No trusted arrow movement')):requestAnimationFrame(check);
     check();
    }),{before,forward});
   };
   await tapPage(true);
   const to=ratio=>l.evaluate((e,r)=>{e.scrollLeft=(getComputedStyle(e).direction==='rtl'?-1:1)*r*(e.scrollWidth-e.clientWidth);},ratio);
   await to(.5);const middle=await state(p,l,label,[true,true]);assert.deepEqual(middle.geometry,a.geometry);
   if(slug==='energetics-heat')await save('middle');
   await to(1);const end=await state(p,l,label,[true,false]);assert.deepEqual(end.geometry,a.geometry);assert.ok(await physicallyHits(last));
   if(slug==='energetics-heat')await save('end');
   if(options.rtl){assert.ok(a.arrows[1].x<a.arrows[0].x);assert.ok(end.left<0);}
   await tapPage(false);
   await to(0);const back=await state(p,l,label,[false,true]);assert.deepEqual(back.geometry,a.geometry);assert.ok(await physicallyHits(first));
   if(slug==='energetics-heat'){
    await to(1);await state(p,l,label,[true,false]);
    await last.tap();assert.equal(await last.getAttribute('aria-pressed'),'true');
    await to(0);await state(p,l,label,[false,true]);
    await first.tap();assert.equal(await first.getAttribute('aria-pressed'),'true');
   }
   if(slug==='acid-strength'&&options.theme==='light'){
    await p.evaluate(()=>document.documentElement.dataset.mode='dark');
    await p.waitForFunction(label=>{
     const l=[...document.querySelectorAll('.car-list')].find(e=>e.getAttribute('aria-label')===label&&e.clientWidth);
     return !!l?.parentElement.style.getPropertyValue('--car-option-local-fill').match(/rgb\(30, 30, 46\)/);
    },label);
    const changed=await state(p,l,label,[false,true]);assert.notDeepEqual(changed.background,a.background);assert.deepEqual(changed.geometry,a.geometry);
   }
  }
  assert.deepEqual(errors,[]);
  console.log('Option edges PASS',slug,options.theme||'light',options.w||390,options.rtl?'RTL':'LTR',overflow?'overflow':'fit',JSON.stringify(a.background));
 }finally{await p.close();}
}
async function scope(){
 for(const options of [{next:false},{desktop:true,w:1220,h:900},{w:820,h:1180}]){
  const {p,errors}=await start(options);
  try{
   await p.goto(url(cases[2][1],options.next!==false),{waitUntil:'domcontentloaded'});
   const t=strip(p,cases[2][2]).locator('..');await t.waitFor({state:'attached',timeout:26000});
   assert.equal(await t.evaluate(e=>getComputedStyle(e).display),'contents');
   assert.equal(await t.locator('.car-arrow').first().evaluate(e=>getComputedStyle(e).display),'none');
   assert.deepEqual(errors,[]);
  }finally{await p.close();}
 }
 const {p,errors}=await start({w:320,h:568});
 try{
  await p.goto(url('chemistry/atoms-bonding-lab/#shapes'),{waitUntil:'domcontentloaded'});
  const wrapped=p.getByRole('group',{name:'Choose a molecule',exact:true});await wrapped.waitFor({timeout:26000});
  const d=await wrapped.evaluate(el=>({rows:new Set([...el.children].map(c=>c.getBoundingClientRect().top)).size,scroll:el.scrollWidth,client:el.clientWidth,carousel:!!el.closest('[data-carousel-lab]')}));
  assert.ok(d.rows>1);assert.equal(d.scroll,d.client);assert.equal(d.carousel,false);assert.deepEqual(errors,[]);
 }finally{await p.close();}
 console.log('Option scope PASS Classic phone, New Design desktop and tablet, and wrapped Shapes/Polarity');
 const {p:home}=await start();
 try{
  await home.goto(origin+'/next/chemistry/',{waitUntil:'domcontentloaded'});
  const generic=strip(home,'Show tools for one unit');await generic.waitFor();
  const g=await generic.evaluate(el=>({lab:el.parentElement.hasAttribute('data-carousel-lab'),mask:getComputedStyle(el).maskImage,shape:getComputedStyle(el.parentElement.querySelector('.car-arrow')).borderRadius}));
  assert.equal(g.lab,false);assert.match(g.mask,/linear-gradient/);assert.equal(g.shape,'50%');
 }finally{await home.close();}
 console.log('Option scope PASS ordinary UnitPicker keeps its round/fade treatment');
}
async function rotate(){
 const {p,errors}=await start();
 try{
  const [,route,label]=cases[4];await p.goto(url(route),{waitUntil:'domcontentloaded'});
  const l=strip(p,label);await l.waitFor();
  await state(p,l,label,[false,true]);
  await p.setViewportSize({width:667,height:375});
  const fit=await state(p,l,label,[false,false]);assert.ok(fit.max<=2);assert.ok(fit.right<=668);
  await p.setViewportSize({width:390,height:844});
  const portrait=await state(p,l,label,[false,true]);assert.ok(portrait.max>2);assert.ok(portrait.right<=391);
  assert.deepEqual(errors,[]);
 }finally{await p.close();}
 console.log('Option rotation PASS Particle arrows cleared and returned on the same page');
}
try{
 for(const theme of ['light','dark'])for(const c of cases)await active(c,{theme});
 await active(cases[2],{w:667,h:375,theme:'dark'});await active(cases[2],{rtl:true});
 await active(cases[4],{w:667,h:375,fit:true});
 await scope();await rotate();
}finally{await browser.close();}
