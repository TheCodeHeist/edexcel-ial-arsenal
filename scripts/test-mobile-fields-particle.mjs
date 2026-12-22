// Run against a Chromium CDP instance and a local Arsenal dev server:
// CDP=http://127.0.0.1:9333 BASE=http://127.0.0.1:4321 node scripts/test-mobile-fields-particle.mjs
// Example Chromium flags: --headless --remote-debugging-port=9333 --user-data-dir=/tmp/arsenal-cdp
// Uses only Node's fetch/WebSocket (Node 22+). Navigates real routes and sends trusted touches.
import assert from 'node:assert/strict';
const cdp=process.env.CDP||'http://127.0.0.1:9333',base=process.env.BASE||'http://127.0.0.1:4321';
const t=await (await fetch(cdp+'/json/new?about:blank',{method:'PUT'})).json(), ws=new WebSocket(t.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve);ws.addEventListener('error',reject)});
let i=0;const replies=new Map();ws.addEventListener('message',e=>{const r=JSON.parse(e.data);if(replies.has(r.id)){const [ok,err]=replies.get(r.id);replies.delete(r.id);r.error?err(r.error):ok(r.result)}});
const call=(method,params={})=>new Promise((ok,err)=>{replies.set(++i,[ok,err]);ws.send(JSON.stringify({id:i,method,params}))});
const js=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);return r.result.value};
async function wait(expression){for(let tries=0;tries<160;tries++){try{if(await js(expression))return}catch{}await new Promise(r=>setTimeout(r,80))}throw new Error('timeout '+expression+' state '+await js('location.href+" "+document.documentElement.dataset.surface+" "+document.querySelector("main:not([hidden])")?.className'))}
async function touch(sel){await wait(`!!document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect().width`);const o=await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:e.contains(document.elementFromPoint(x,y))}})()`);assert.equal(o.hit,true,JSON.stringify(o)+' '+sel);for(const p of ['touchStart','touchEnd'])await call('Input.dispatchTouchEvent',{type:p,touchPoints:p==='touchStart'?[{x:o.x,y:o.y}]:[]})}
await call('Page.enable');
const metrics=async(w,h,mobile=true)=>{await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile,screenWidth:w,screenHeight:h});await call('Emulation.setTouchEmulationEnabled',{enabled:mobile});};
await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
const initialLayout=await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('arsenal-layout', JSON.stringify('next'))`});
const b='.sim-standard-drawer .drawer-dock-tabs button', open='.sim-standard-drawer .drawer-persistent-sheet.open', top='.top .app-mode-pill';
const cases=[['fields','fields-lab',['electric','magnetic','lorentz','induction','gravity'],['practice']],['particles','particle-lab',['accel','detect','nucleus','matter'],['table','reactions','practice']]];
for(const [w,h] of process.env.FOIL_ONLY ? [] : [[390,844],[667,375]]){
await metrics(w,h);
for(const [lab,route,modes,inline] of cases){
await call('Page.navigate',{url:base+'/physics/'+route+'/#'+modes[0]});await wait(`document.documentElement.dataset.surface==="phone"&&!!document.querySelector(${JSON.stringify(b)})`);
for(const m of modes){
 await js(`location.hash=${JSON.stringify(m)}`);
 const id='#sim-controls-'+lab+'-'+m;
 await wait(`document.documentElement.dataset.appWorkspace==="1"&&!!document.querySelector(${JSON.stringify(id)})`);
 // Wait for stage layout and asynchronous view mounting to settle before testing the invariant.
 const stageRect=()=>js('JSON.stringify(document.querySelector("main:not([hidden])>.stage").getBoundingClientRect())');
 let before=await stageRect(), stable=0;
 for(let n=0;n<30 && stable<3;n++){await new Promise(r=>setTimeout(r,100));const next=await stageRect();stable=next===before?stable+1:0;before=next;}
 assert.equal(stable,3,'stage geometry must settle before drawer test');
 assert.equal(await js(`document.querySelectorAll(${JSON.stringify(b)}).length`),1);
 await touch(b);
 await wait(`!!document.querySelector(${JSON.stringify(open)})`);
 assert.equal(await js('JSON.stringify(document.querySelector("main:not([hidden])>.stage").getBoundingClientRect())'),before);
 const detail=await js(`(()=>{const d=document.querySelector(${JSON.stringify(id)}),body=d.querySelector(".sheet-body"),button=document.querySelector(${JSON.stringify(b)}),pill=button.parentElement.getBoundingClientRect();return {center:pill.x+pill.width/2,parts:[...body.querySelectorAll(".panel[aria-label]")].map(e=>e.getAttribute("aria-label")),scrollHeight:body.scrollHeight,thumb:getComputedStyle(body).scrollbarWidth}})()`);
 assert.ok(Math.abs(detail.center-w/2)<1);assert.equal(detail.thumb,'none');assert.ok(detail.parts.length);
 if(lab==='particles'){const wanted={accel:'How it works',detect:'What happened',nucleus:'Results',matter:'Energy before and after'}[m];assert.ok(detail.parts.includes(wanted),JSON.stringify(detail));}
 await touch(top);
 await wait(`!!document.querySelector(".beta-mode-sheet:not(.mode-leaving)") && !document.querySelector(${JSON.stringify(open)})`);
 await touch('.beta-mode-sheet .app-sheet-head button');
 await wait('!document.querySelector(".beta-mode-sheet")');
 console.log('PASS',w,h,lab,m,JSON.stringify(detail));
}
for(const m of inline){await js(`location.hash=${JSON.stringify(m)}`);await wait(`!document.querySelector(${JSON.stringify(b)})`);assert.equal(await js('!!document.querySelector("main:not([hidden])")'),true);console.log('PASS inline',w,h,lab,m);}
}}
for(const [lab,route,modes] of process.env.FOIL_ONLY ? [] : cases){await metrics(1366,900,false);await call('Page.navigate',{url:base+'/physics/'+route+'/#'+modes[0]});await wait('!!document.querySelector("main:not([hidden])>.side")');assert.equal(await js(`document.querySelectorAll(${JSON.stringify(b)}).length`),0);console.log('PASS desktop',lab)}
await metrics(320,640);
await call('Page.navigate',{url:base+'/physics/particle-lab/#nucleus'});
await wait('document.documentElement.dataset.appWorkspace==="1"&&!!document.querySelector("#sim-controls-particles-nucleus")');
await touch(b);
const foil='.foil-option-strip .picker[aria-label="Foil"]';
await wait(`!!document.querySelector(${JSON.stringify(foil)})?.clientWidth`);
await js(`document.querySelector(${JSON.stringify(foil)}).scrollIntoView({block:"center",inline:"nearest"})`);
const beforeFoil=await js(`(()=>{const e=document.querySelector(${JSON.stringify(foil)});return {width:e.clientWidth,scrollWidth:e.scrollWidth}})()`);
assert.ok(beforeFoil.scrollWidth>beforeFoil.width,JSON.stringify(beforeFoil));
const foilNext = '[aria-label="Scroll right: Foil"]:not([disabled])';
await wait(`!!document.querySelector(${JSON.stringify(foilNext)})`);
for(let step=0;step<4 && await js(`!!document.querySelector(${JSON.stringify(foilNext)})`);step++){
  const prior=await js(`document.querySelector(${JSON.stringify(foil)}).scrollLeft`);
  await touch(foilNext);
  await wait(`document.querySelector(${JSON.stringify(foil)}).scrollLeft>${prior}`);
  // The CSS edge remains over the scrolling right edge until the arrow settles.
  await new Promise(resolve=>setTimeout(resolve,350));
}
await wait(`!document.querySelector(${JSON.stringify(foilNext)})`);
await touch(foil+' button:last-child');
assert.equal(await js(`document.querySelector(${JSON.stringify(foil+' button:last-child')}).ariaPressed`),'true');
console.log('PASS narrow OptionStrip Foil: overflow, real chevron tap, and actual aluminium selection',beforeFoil);
await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:initialLayout.identifier});
await call('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('arsenal-layout', JSON.stringify('classic'))`});
await metrics(390,844);
for(const [lab,route,modes] of cases){await call('Page.navigate',{url:base+'/physics/'+route+'/#'+modes[0]});await wait('document.documentElement.dataset.surface==="phone"&&!!document.querySelector("main:not([hidden])>.side")');assert.equal(await js(`document.querySelectorAll(${JSON.stringify(b)}).length`),0);console.log('PASS Classic',lab)}
ws.close();
