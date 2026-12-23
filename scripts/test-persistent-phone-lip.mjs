// Run against the built site: PLAYWRIGHT_MODULE=/path/to/playwright node scripts/test-persistent-phone-lip.mjs http://127.0.0.1:4321
// Optional: CHROMIUM_EXECUTABLE and LIP_EVIDENCE (screenshots and every sampled frame).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=process.argv[2]||process.env.ARSENAL_URL||'http://127.0.0.1:4321';
const out=process.env.LIP_EVIDENCE;
if(out) mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});try{
for(const kind of ['single','group']) for(const [width,height,reduced] of [[390,844,false],[667,375,false],[390,844,true]]){
 const p=await b.newPage({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:reduced?'reduce':'no-preference'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
 await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
 const path=kind==='single'?'/next/chemistry/atoms-bonding-lab/#shapes':'/next/chemistry/kinetics-lab/#collide';
 await p.goto(root+path,{waitUntil:'domcontentloaded'});
 const shell=kind==='single'?'.ui-persistent':'.group-shell';
 const rail=kind==='single'?'.ui-persistent-launcher':'.group-rail';
 const tap=kind==='single'?p.locator(rail):p.locator(rail).getByRole('button',{name:'Learn',exact:true});
 await tap.waitFor();await p.waitForTimeout(400);
 await p.evaluate(({shell,rail})=>{
  const s=document.querySelector(shell), r=document.querySelector(rail);
  const read=()=>{const b=s.getBoundingClientRect(),q=r.getBoundingClientRect(),css=getComputedStyle(s);
  const m=css.clipPath.split(' round ')[0].match(/-?[\d.]+px/g)?.map(parseFloat)||[];
  const cut=m[2]??m[0]??0,top=m[0]??0;
  const anim=s.getAnimations().find(a=>a.effect?.target===s&&a.effect.getKeyframes()[0]?.clipPath);
  return [b.bottom-cut,q.bottom,b.top+top,anim?.currentTime??null,css.boxShadow,b.height];};
  window.__edge={read, before:read(), data:[], release:0};
  const run=()=>{const e=window.__edge;if(!e.release||performance.now()-e.release<430){if(e.release)e.data.push(read());requestAnimationFrame(run)}};
  window.addEventListener('pointerup',()=>{window.__edge.release=performance.now()},{once:true,capture:true});requestAnimationFrame(run);
 },{shell,rail});
 await tap.tap();await p.waitForTimeout(reduced?160:450);
 const observed=await p.evaluate(()=>({...window.__edge,after:window.__edge.read()}));
 const [rest,railBottom,top]=observed.before;
 assert.ok(Math.abs(observed.after[0]-rest-4)<.3,JSON.stringify({kind,width,rest,after:observed.after}));
 assert.ok(Math.abs(observed.after[1]-railBottom)<.3,JSON.stringify({kind,width,railBottom,after:observed.after}));
 assert.equal(observed.after[4],'none');
 const moving=observed.data.filter(x=>x[3]!==null);
 if(!reduced){
  assert.ok(moving.length>3);
  const edges=moving.map(x=>x[0]-rest);
  assert.ok(edges[0]<1.1&&edges.at(-1)>3.8);
  assert.ok(edges.every((e,i)=>!i||e>=edges[i-1]-.1));
  assert.ok(moving.every(x=>Math.abs(x[1]-railBottom)<.3&&x[4]==='none'));
  assert.ok(moving[0][2]>=top-80);
 } else assert.equal(moving.length,0);
 if(out) await p.screenshot({path:out+'/'+kind+'-'+width+(reduced?'-reduced':'')+'-open.png'});
 const notch=p.locator(shell+' .ui-notch');
 if(!reduced && height<400){
  const r=await notch.boundingBox(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let d=12;d<=72;d+=12)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-d}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForTimeout(440);
  assert.ok((await p.locator(shell).boundingBox()).height>observed.after[5]+25);
 }
 await tap.tap();await p.waitForTimeout(reduced?160:440);
 const closed=await p.evaluate(()=>window.__edge.read());
 assert.ok(Math.abs(closed[0]-rest)<.3);
 assert.deepEqual(errors,[]);
 if(out) writeFileSync(out+'/'+kind+'-'+width+(reduced?'-reduced':'')+'.json',JSON.stringify(observed));
 console.log(kind,width,height,reduced,'painted lower edge',rest,observed.after[0],'rail',railBottom,observed.after[1],'samples',moving.slice(0,5).map(x=>+(x[0]-rest).toFixed(2)),'close',closed[0]);
 await p.close();
}
for(const [layout,width] of [['classic',390],['next',1280]]){
 const p=await b.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
 await p.addInitScript(layout=>localStorage.setItem('arsenal-layout',JSON.stringify(layout)),layout);
 for(const [lab,hash] of [['atoms-bonding-lab','shapes'],['kinetics-lab','collide']]){
  await p.goto(root+(layout==='next'?'/next':'')+'/chemistry/'+lab+'/#'+hash,{waitUntil:'domcontentloaded'});
  await p.locator('.layout:not([hidden]) > .stage:visible').first().waitFor();
  assert.equal(await p.locator('.ui-persistent, .ui-persistent-group').count(),0);
 }
 console.log(layout,width,'no new-design phone persistent drawer');
 await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
