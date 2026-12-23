// Run with a local Astro dev server or a build, and Playwright installed outside the repo.
// PLAYWRIGHT_MODULE=/path/to/playwright node scripts/test-persistent-dock-return.mjs http://localhost:4321
// Optional CHROMIUM_EXECUTABLE and DRAWER_RETURN_TRACE_DIR preserve exact rendered frame data.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.argv[2] || process.env.BASE_URL || 'http://localhost:4321';
const dest = process.env.DRAWER_RETURN_TRACE_DIR;
const cases = [
  ['stats', '/maths/stats-lab/#prob', 'Controls'],
  ['mechanics', '/next/maths/mechanics-lab/#elastic', 'Controls'],
  ['d-block', '/next/chemistry/d-block-colour-bench/#explore', 'Stock', 'Notebook'],
  ['kinetics', '/chemistry/kinetics-lab/#measure', 'Controls', 'Learn'],
  ['circuit', '/next/physics/circuit-builder/#build', 'Parts', 'Inspector'],
];
const almost = (a,b,tolerance=1.5) => Math.abs(a-b)<=tolerance;
const finish = (page, selector, open) => page.waitForFunction(({selector,open}) => {
  const el=document.querySelector(selector);
  return el && !el.hasAttribute('data-moving') && (el.getBoundingClientRect().height>100)===open;
}, {selector,open});
async function openCase(browser, test, width, height, reduced=false, layout='next', preferences={}) {
  const [id,path,label,peer]=test, group=!!peer;
  const viewport={width,height};
  const c=await browser.newContext({...devices['iPhone 13'],viewport,screen:viewport,deviceScaleFactor:1,
    reducedMotion:reduced?'reduce':'no-preference', serviceWorkers:'block'});
  await c.addInitScript(({layout,preferences})=>{
    localStorage.setItem('arsenal-layout',JSON.stringify(layout));
    for(const [name,value] of Object.entries(preferences)) localStorage.setItem(name,JSON.stringify(value));
  }, {layout,preferences});
  const p=await c.newPage();
  p.setDefaultTimeout(11000);
  await p.goto(new URL(path,base).href,{waitUntil:'domcontentloaded',timeout:35000});
  await p.addStyleTag({content:'astro-dev-toolbar{display:none!important}'});
  const selector=group?'.group-shell':'.ui-persistent';
  const rail=group?p.locator('.group-rail'):p.locator('.ui-persistent-launcher');
  const button=group?rail.getByRole('button',{name:label,exact:true}):rail;
  const switchTo=peer?rail.getByRole('button',{name:peer,exact:true}):button;
  return {id,p,c,selector,rail,button,switchTo,group};
}
async function trace(p,selector) {
  // Measure the visible clip, not the underlying fixed-size animation plane.
  await p.evaluate(selector=>{
    const el=document.querySelector(selector);
    const stage=[...document.querySelectorAll('.layout:not([hidden]) > .stage')].find(n=>n.getBoundingClientRect().height>0);
    const rail=document.querySelector(selector==='.group-shell'?'.group-rail':'.ui-persistent-launcher');
    const trace=window.dockReturnTrace={frames:[],actions:0,done:false};
    let started;
    const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
    const read=()=>{
      const [x,y,w,h]=rect(el), css=getComputedStyle(el).clipPath;
      const lengths=css==='none'?[0]:css.split(' round ')[0].match(/-?[\d.]+px/g).map(s=>parseFloat(s));
      const [t,r=t,b=t,l=r]=lengths;
      const motion=el.getAnimations().find(a=>a.effect?.target===el&&a.effect.getKeyframes()[0]?.clipPath);
      const timing=motion?.effect.getTiming();
      trace.frames.push({t:Math.round(performance.now()-started),action:trace.actions,planeHeight:h,
        top:y+t,bottom:y+h-b,width:Math.max(0,w-l-r),center:x+(w+l-r)/2,height:Math.max(0,h-t-b),
        elapsed:motion?.currentTime, duration:timing?.duration,easing:timing?.easing,
        rail:rect(rail),stage:stage?rect(stage):null});
    };
    const frame=()=>{
      read();
      if(performance.now()-started<720)requestAnimationFrame(frame);
      else trace.done=true;
    };
    rail.addEventListener('click',()=>{
      trace.actions++;
      if(started===undefined){started=performance.now();read();requestAnimationFrame(frame);}
      else read();
    },{capture:true});
  },selector);
}
async function result(p) {
  await p.waitForFunction(()=>window.dockReturnTrace?.done);
  return p.evaluate(()=>window.dockReturnTrace);
}
async function keep(name, report) {
  if(dest){await mkdir(dest,{recursive:true});await writeFile(dest+'/'+name+'.json',JSON.stringify(report,null,2));}
}
async function normalClose(browser,test,width,height) {
  const {id,p,c,selector,rail,button,group}=await openCase(browser,test,width,height);
  try {
    if(id==='mechanics') {
      // Its live tension/slack captions can wrap onto another line independently of the drawer.
      await p.getByRole('button',{name:'Pause',exact:true}).tap();
      await p.getByRole('button',{name:'Play',exact:true}).waitFor();
    }
    await p.evaluate(()=>document.fonts.ready);
    const stationary=await rail.boundingBox();
    await trace(p,selector);
    await button.tap();await finish(p,selector,true);
    const opening=await result(p);await keep(id+'-'+width+'-open',opening);
    const openingFrames=opening.frames, openAt=openingFrames.at(-1), openingAnims=openingFrames.filter(f=>f.duration!==undefined);
    assert.ok(openingAnims.length>=4&&openingAnims.every(f=>f.duration===360&&f.easing==='cubic-bezier(0.2, 0.8, 0.23, 1)'),
      id+' uses the original persistent opening motion');
    assert.ok(openingFrames.every((f,i)=>f.height<=openAt.height+1&&f.top>=openAt.top-1&&
      (i===0||f.height>=openingFrames[i-1].height-1)),id+' grows without overshooting the selected height');
    if(id==='mechanics') {
      // Wait for independent stage-caption and mount rendering after Pause.
      await p.evaluate(async()=>{
        const stage=document.querySelector('.layout:not([hidden]) > .stage');
        if(!stage)return;
        let previous='',stable=0;
        for(let i=0;i<60&&stable<8;i++){
          await new Promise(resolve=>requestAnimationFrame(resolve));
          const r=stage.getBoundingClientRect(), key=[r.x,r.y,r.width,r.height].join();
          stable=key===previous?stable+1:0;
          previous=key;
        }
      });
    }
    await trace(p,selector);
    await button.tap();await finish(p,selector,false);
    const report=await result(p);await keep(id+'-'+width+'-close',report);
    assert.equal(report.actions,1);
    const {frames}=report, start=frames[0], end=frames.at(-1);
    const moving=frames.filter(f=>f.duration!==undefined);
    assert.ok(moving.length>=4,id+' must visibly animate');
    assert.ok(moving.every(f=>f.duration===360&&f.easing==='cubic-bezier(0.2, 0.8, 0.23, 1)'),
      id+' should decelerate into its dock on the original 360 ms timing');
    assert.ok(frames.every(f=>f.height>=end.height-2&&almost(f.center,end.center)),id+' never disappears or shifts sideways');
    assert.ok(frames.every(f=>almost(f.bottom,end.bottom,group?4.5:1)),id+' stays flush with its launcher floor');
    assert.ok(start.stage&&frames.every(f=>f.stage&&f.stage.every((value,i)=>almost(value,start.stage[i]))),
      id+' never shifts the working stage');
    assert.ok(frames.every((f,i)=>i===0||(f.height<=frames[i-1].height+2&&f.width<=frames[i-1].width+2)),id+' returns monotonically');
    if(group)assert.deepEqual(await rail.boundingBox(),stationary);
    assert.ok(almost(end.height,52));
    const half=moving.reduce((a,b)=>Math.abs(a.elapsed-180)<Math.abs(b.elapsed-180)?a:b);
    assert.ok((start.height-half.height)/(start.height-end.height)>.7,id+' should already be braking at mid-time');
    console.log('PASS dock return',id,width,height,'height',Math.round(start.height),Math.round(half.height),Math.round(end.height));
  }finally{await c.close();}
}
async function reverse(browser,test) {
  const {id,p,c,selector,button,switchTo,group}=await openCase(browser,test,390,844);
  try{
    await button.tap();await finish(p,selector,true);
    await p.locator(selector+' .ui-notch').press('End');
    await p.waitForFunction(s=>document.querySelector(s)?.getBoundingClientRect().height>750&&!document.querySelector(s)?.hasAttribute('data-moving'),selector);
    const tapAt=async b=>{const r=await b.boundingBox();await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);};
    await trace(p,selector);
    await tapAt(button);
    await p.waitForFunction(()=>window.dockReturnTrace?.frames.some(f=>f.duration===360&&f.elapsed>=65));
    await tapAt(switchTo);
    const report=await result(p);await keep(id+'-reverse',report);
    assert.equal(report.actions,2);
    const first=report.frames.findIndex(f=>f.action===2);
    const a=report.frames[first], b=report.frames[first+1];
    assert.ok(a&&b&&b.height>=52&&Math.abs(b.top-a.top)<70&&Math.abs(b.width-a.width)<35,id+' has no blank/jumping reversal frame');
    assert.ok(report.frames.every(f=>f.height>=50),id+' stays painted during reversal');
    assert.equal(await switchTo.getAttribute('aria-expanded'),'true');
    await finish(p,selector,true);
    if(group){
      assert.equal(await button.getAttribute('aria-expanded'),'false');
      await button.tap();
      await p.waitForFunction(s=>document.querySelector(s)?.getBoundingClientRect().height>750&&!document.querySelector(s)?.hasAttribute('data-moving'),selector);
    }
    console.log('PASS controlled reverse',id,group?'peer and previous snap restored':'same launcher');
  }finally{await c.close();}
}
async function swipeToPeer(browser) {
  const {p,c,selector,button,switchTo}=await openCase(browser,cases[2],390,844,false,'next',
    {'arsenal-drawer-snap:d-block-colour-bench:stock':'compact'});
  try{
    await button.tap();await finish(p,selector,true);
    await p.waitForFunction(s=>{
      const el=document.querySelector(s);
      return Math.abs(el.getBoundingClientRect().height-426)<1&&!el.hasAttribute('data-moving');
    },selector);
    const client=await c.newCDPSession(p), notch=await p.locator(selector+' .ui-notch').boundingBox();
    const x=notch.x+notch.width/2,y=notch.y+notch.height/2;
    const dispatch=(type,dy=0)=>client.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'?[]:[{x,y:y+dy,id:1}],
    });
    await dispatch('touchStart');
    for(let i=1;i<=7;i++) { await dispatch('touchMove',i*28); await p.waitForTimeout(10); }
    // End a deliberate drag, not a touch fling. Chromium can suppress its
    // subsequent synthesized click after a fling, even on a different control.
    await p.waitForTimeout(90);
    await dispatch('touchEnd');
    await p.waitForFunction(s=>{
      const el=document.querySelector(s);
      return el.hasAttribute('data-moving')&&el.getAnimations().some(a=>a.effect?.getTiming().duration===360&&a.currentTime>=100);
    },selector);
    assert.equal(await button.getAttribute('aria-expanded'),'false','swipe commits closed before the animation ends');
    const peer=await switchTo.boundingBox();
    await switchTo.evaluate((target,s)=>{
      target.addEventListener('click',e=>{
        const el=document.querySelector(s);
        const returning=el.getAnimations().some(a=>a.effect?.getTiming().duration===360&&a.playState==='running');
        window.peerDuringReturn=e.isTrusted&&returning;
      },{capture:true,once:true});
    },selector);
    const contact=[{x:peer.x+peer.width/2,y:peer.y+peer.height/2,id:2}];
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:contact});
    await p.waitForTimeout(45);
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await p.waitForFunction(()=>window.peerDuringReturn===true);
    assert.equal(await switchTo.getAttribute('aria-expanded'),'true');
    await p.waitForFunction(s=>{
      const el=document.querySelector(s);
      return Math.abs(el.getBoundingClientRect().height-426)<1&&!el.hasAttribute('data-moving');
    },selector);
    console.log('PASS real swipe-close then same-height peer without an invisible (but expanded) drawer');
  }finally{await c.close();}
}
async function reducedAndLegacy(browser) {
  for(const test of [cases[0],cases[2]]){
    const {id,p,c,selector,button}=await openCase(browser,test,667,375,true);
    try{
      await button.tap();await finish(p,selector,true);
      await trace(p,selector);
      await button.tap();await finish(p,selector,false);
      const r=await result(p);
      assert.ok(r.frames.every(f=>f.duration===undefined),'reduced motion never starts a dock transition');
      assert.ok(almost(r.frames.at(-1).height,52));
      console.log('PASS reduced motion',id);
    }finally{await c.close();}
  }
  const {p,c}=await openCase(browser,cases[0],390,844,false,'classic');
  try{
    assert.equal(await p.locator('.ui-persistent,.ui-persistent-group').count(),0);
    await p.getByRole('tab',{name:'Controls',exact:true}).tap();
    await p.getByRole('complementary',{name:'Probability controls'}).waitFor();
    const tools=p.getByRole('button',{name:'Tools and settings',exact:true});
    await tools.tap();
    const dialog=p.getByRole('dialog',{name:'Tools and settings',exact:true});
    await dialog.waitFor();
    const box=dialog.locator('.ui-dialog-box');
    await box.evaluate(async n=>{await Promise.allSettled(n.getAnimations().map(a=>a.finished));});
    await box.evaluate(n=>{
      window.nativeExit=[];
      const original=n.animate;
      n.animate=function(frames,options){
        window.nativeExit.push(typeof options==='number'?options:options?.duration);
        return original.call(this,frames,options);
      };
    });
    await p.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.ok((await p.evaluate(()=>window.nativeExit)).includes(220),'generic native dialog retains its 220 ms exit');
    console.log('PASS Classic legacy Controls and unchanged native dialog exit');
  }finally{await c.close();}
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl']});
try{
 for(const test of cases) await normalClose(browser,test,390,844);
 await normalClose(browser,cases[2],667,375);
 await normalClose(browser,cases[4],667,375);
 await reverse(browser,cases[0]);
 await reverse(browser,cases[2]);
 await swipeToPeer(browser);
 await reducedAndLegacy(browser);
}finally{await browser.close();}
