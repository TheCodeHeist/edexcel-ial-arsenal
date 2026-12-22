import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Usage: CHROMIUM_PATH=/path/to/chromium node scripts/test-mobile-acid-energetics.mjs [base URL]
// Node 22+ and a running Astro server are required. No WebGL or device claim.
const base=new URL(process.argv[2] ?? process.env.BASE_URL ?? 'http://localhost:4321').href.replace(/\/$/,'');
const chr=process.env.CHROMIUM_PATH || 'chromium';
const profile=await mkdtemp(join(tmpdir(),'arsenal-acen-'));
const p=spawn(chr,['--headless','--no-sandbox','--disable-gpu','--disable-3d-apis','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let spawnError;
p.on('error', error => { spawnError=error; });
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,label){for(let i=0;i<105;i++){if(spawnError)throw spawnError;try{const x=await f();if(x)return x}catch{} await sleep(100)}throw Error('Timed out: '+label)}
let ws;
try{
  const port=await until(async()=> (await readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0],'Chromium port');
  const tab=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');
  ws=new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let id=0; const pending=new Map();
  ws.addEventListener('message',evt=>{const a=JSON.parse(evt.data),h=pending.get(a.id);if(h){pending.delete(a.id);a.error?h[1](Error(a.error.message)):h[0](a.result)}});
  const send=(method,params={})=>new Promise((res,rej)=>{pending.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}))});
  const evaluate=async expression=>{ const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value };
  await send('Page.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:700,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:844});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('arsenal-layout',JSON.stringify('next')); localStorage.setItem('arsenal-motion',JSON.stringify('reduced'));"});
  async function mode(key,launch,panel) {
    await evaluate('location.hash='+JSON.stringify(key));
    const map={strength:'ac-str',titration:'ac-tit',burette:'ac-bur',buffers:'ac-buf',salts:'ac-salts',calorimetry:'en-cal',hess:'en-hess',bonds:'en-bonds',bornhaber:'en-bh',entropy:'en-ent'};
    await until(()=>evaluate('Boolean(document.querySelector(".layout.'+map[key]+':not([hidden])"))'),key+' staged');
    await sleep(200);
    const choose='Array.from(document.querySelectorAll('+JSON.stringify(launch)+')).find(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=="hidden")';
    await until(()=>evaluate('Boolean('+choose+')'),key+' launcher');
    await evaluate('('+choose+').click()');
    await until(()=>evaluate('Boolean(document.querySelector('+JSON.stringify(panel+'.open')+'))'),key+' draw');
    return choose;
  }
  const acidModes=['strength','titration','burette','buffers','salts'];
  await send('Page.navigate',{url:base+'/chemistry/acid-base-lab/#strength'});
  await until(()=>evaluate("document.documentElement.dataset.surface==='phone' && !!document.querySelector('.acid-controls-dock')"),'mobile Strength');
  const acidPanel='#acid-base-controls-sheet';
  let strengthLauncher=await mode('strength','.acid-controls-dock .drawer-dock-tabs button',acidPanel);
  await evaluate("document.querySelector('#acid-base-controls-sheet .sheet-grab').click()");
  assert.equal(await evaluate("document.querySelector('#acid-base-controls-sheet').dataset.snap"),'expanded');
  await evaluate('('+strengthLauncher+').click()');
  await mode('strength','.acid-controls-dock .drawer-dock-tabs button',acidPanel);
  assert.equal(await evaluate("document.querySelector('#acid-base-controls-sheet').dataset.snap"),'expanded');
  await evaluate("document.querySelector('.top .app-mode-pill').click()");
  await until(()=>evaluate("!!document.querySelector('.beta-mode-sheet.smooth-mode-sheet') && !document.querySelector('#acid-base-controls-sheet.open')"),'mode picker handoff');
  await evaluate("document.querySelector('.beta-mode-sheet .app-mode-item').click()");
  await until(()=>evaluate("!document.querySelector('.beta-mode-sheet')"),'mode picker close');
  for(const key of acidModes.slice(1)) {
    const opener=await mode(key,'.acid-controls-dock .drawer-dock-tabs button',acidPanel);
    await evaluate('('+opener+').click()');
    await until(()=>evaluate("!document.querySelector('#acid-base-controls-sheet.open')"),key+' closed');
  }
  console.log('PASS Acid five lab drawers, remembered Strength height, smooth nonstacking mode picker');
  await send('Page.navigate',{url:base+'/chemistry/energetics-lab/#calorimetry'});
  await until(()=>evaluate("!!document.querySelector('.energetics-cal-drawer')"),'Heat');
  const heat='#energetics-cal-sheet';
  const heatOpen=await mode('calorimetry','.energetics-cal-drawer .drawer-dock-tabs button',heat);
  await evaluate("document.querySelector('#energetics-cal-sheet .sheet-grab').click()");
  assert.equal(await evaluate("document.querySelector('#energetics-cal-sheet').dataset.snap"),'expanded');
  await evaluate('('+heatOpen+').click()');
  await mode('calorimetry','.energetics-cal-drawer .drawer-dock-tabs button',heat);
  assert.equal(await evaluate("document.querySelector('#energetics-cal-sheet').dataset.snap"),'expanded');
  await evaluate('('+heatOpen+').click()');
  for(const key of ['hess','bonds','bornhaber','entropy']){
    const id='#sim-controls-energetics-'+key;
    const open=await mode(key,'.sim-standard-drawer .drawer-dock-tabs button',id);
    assert(await evaluate('!!document.querySelector('+JSON.stringify(id+' .side')+')'));
    await evaluate('('+open+').click()');
    await until(()=>evaluate('!document.querySelector('+JSON.stringify(id+'.open')+')'),key+' closed');
  }
  await evaluate("location.hash='practice'");
  await until(()=>evaluate("!document.querySelector('.sim-standard-drawer, .energetics-cal-drawer')"),'Practice unchanged');
  console.log('PASS all five Energetics Beta drawers, Heat memory, original contents and Practice exclusion');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('arsenal-layout',JSON.stringify('classic'));"});
  for(const [url,selector] of [['acid-base-lab/#strength','.ac-str .side'],['energetics-lab/#hess','.en-hess .side']]){
    await send('Page.navigate',{url:base+'/chemistry/'+url});
    await until(()=>evaluate('Boolean(document.querySelector('+JSON.stringify(selector)+'))'),'Classic '+url);
    assert(await evaluate("!document.querySelector('.sim-standard-drawer,.acid-controls-dock')"));
  }
  console.log('PASS Classic phone keeps original inline workspace structure for Acid Strength and Energetics Hess');
}finally {ws?.close();p.kill();await sleep(300);await rm(profile,{force:true,recursive:true}).catch(()=>{});}
