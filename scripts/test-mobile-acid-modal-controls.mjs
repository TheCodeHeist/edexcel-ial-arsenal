// Run against the site with Playwright installed outside the repo.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const near=(a,b,t=2)=>Math.abs(a-b)<=t;
const goto=(p,layout,mode)=>p.goto(new URL('/chemistry/acid-base-lab/#'+mode,base).href,{waitUntil:'domcontentloaded'});
const selector={burette:'ac-bur',salts:'ac-salts'};
const heading={burette:'Titres table',salts:'Definitions & exam rules'};
const testlog=(...a)=>console.log(...a);
async function visibleStop(p,id,ratio,h){
  await p.waitForFunction(([id,ratio,h])=>{
    const modal=document.querySelector('#'+id+':modal'), box=modal?.querySelector('.ui-dialog-box');
    return box && !box.getAnimations().some(a=>a.playState==='running') &&
      Math.abs((h-box.getBoundingClientRect().top)/h-ratio)<.045;
  },[id,ratio,h]);
  return p.locator('#'+id+' .ui-dialog-box').boundingBox();
}
function sameBox(a,b) {
  for(const prop of ['x','y','width','height']) assert.ok(near(a[prop],b[prop]),'stage '+prop+': '+a[prop]+' → '+b[prop]);
}
async function physicalDrag(cdp,p,handle,dy,sheet){
  const bounds=await handle.boundingBox(),x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
  assert.ok(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('.ui-notch'),[x,y]),'native touch starts on the painted handle');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
  for(let i=1;i<=6;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/6,id:1}]});
    await p.waitForTimeout(18);
  }
  assert.equal(await sheet.getAttribute('data-dragging'),'');
  // Headless Chromium may coalesce the last touch move onto its next frame.
  // Keep the same contact down until that exact position is actually painted.
  await p.waitForFunction(([id,top])=>{
    const n=document.querySelector('#'+id+' .ui-notch');
    return n && Math.abs(n.getBoundingClientRect().top-top)<=3;
  },[await sheet.getAttribute('id'),bounds.y+dy],{timeout:3000});
  const displaced=(await handle.boundingBox()).y-bounds.y;
  assert.ok(near(displaced,dy,3),`the complete modal tracking: expected dy=${dy}; actual dy=${displaced}`);
  // Rest before letting go. After a flick the browser itself ignores taps for about half a second, on any page.
  await p.waitForTimeout(150);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function sceneReady(p){
  await p.waitForFunction(()=>!!document.querySelector('main.ac-bur:not([hidden]) canvas')?.clientWidth);
}
async function activeSelector(p,mode){return p.locator('main.'+selector[mode]+':not([hidden]) .stage');}
async function nativeCase(ctx,viewport,full){
  const p=await ctx.newPage();p.setDefaultTimeout(30000);
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  const cdp=await ctx.newCDPSession(p);
  if(viewport.width>viewport.height)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{left:39,right:13,bottom:21,top:0}});
  const launcher=p.locator('.app-deck-tab[aria-haspopup="dialog"]').filter({hasText:'Controls'});
  for(const mode of ['burette','salts']){
    await goto(p,'next',mode);
    if(mode==='burette')await sceneReady(p);
    const stage=await activeSelector(p,mode), id='acidbase-'+mode+'-controls';
    const sheet=p.locator('#'+id);
    const cap=p.locator('.app-deck-cap');
    await launcher.waitFor();
    assert.equal(await launcher.getAttribute('aria-controls'),id);
    assert.ok(await p.locator('.app-deck-bar').isVisible());
    assert.equal(await p.locator('main.'+selector[mode]+' > .side').count(),0);
    if(mode==='burette'){
      await stage.getByRole('button',{name:/^\+0.10 cm/}).tap();
      assert.match(await stage.locator('.hud.tl b').textContent(),/0.10 cm/);
      await stage.getByRole('button',{name:'Record titre'}).tap();
    }else{
      const opt=stage.getByRole('button',{name:'Ammonium chloride',exact:true});
      await opt.scrollIntoViewIfNeeded();
      await opt.tap();assert.equal(await opt.getAttribute('aria-pressed'),'true');
      assert.ok(await stage.getByText('5.3',{exact:true}).isVisible());
    }
    const baseline=await stage.boundingBox();
    await launcher.tap();
    const compact=await visibleStop(p,id,.5,viewport.height);
    assert.equal(await cap.count(),0);
    assert.deepEqual(await sheet.evaluate(e=>{
      const scrim=getComputedStyle(e,'::before');
      return [scrim.backgroundColor,scrim.opacity];
    }),['rgba(10, 12, 20, 0.22)','1'],'settled native scrim is the shared neutral dim');
    assert.equal(await p.locator('html').getAttribute('data-app-deck'),'stage');
    assert.ok(await sheet.getByRole('heading',{name:heading[mode],exact:true}).isVisible());
    const done=sheet.getByRole('button',{name:'Done',exact:true});
    assert.ok((await done.boundingBox()).height>=36,'comfortable Done target');
    sameBox(baseline,await stage.boundingBox());
    const notch=sheet.locator('.ui-notch');
    await physicalDrag(cdp,p,notch,-Math.round(viewport.height*.28),sheet);
    await visibleStop(p,id,.94,viewport.height);
    sameBox(baseline,await stage.boundingBox());
    if(mode==='burette')assert.ok(await sheet.getByRole('cell',{name:'0.10',exact:true}).isVisible());
    await done.tap();await sheet.waitFor({state:'hidden'});
    assert.deepEqual(await launcher.evaluate(n=>[document.activeElement===n,n.matches(':focus-visible')]),
      [true,false],'touch Done restores opener focus without a keyboard ring');
    await launcher.tap();await visibleStop(p,id,.94,viewport.height);
    await p.keyboard.press('Tab');
    assert.equal(await sheet.evaluate(n=>n.contains(document.activeElement)&&document.activeElement.matches(':focus-visible')),true,
      'real keyboard Tab keeps visible focus inside the native modal');
    await p.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
    assert.deepEqual(await launcher.evaluate(n=>[document.activeElement===n,n.matches(':focus-visible')]),
      [true,true],'keyboard Escape restores a visible focus ring to the opener');
    if(full){
      await p.reload({waitUntil:'domcontentloaded'});await launcher.tap();await visibleStop(p,id,.94,viewport.height);
      const b=await notch.boundingBox();
      await p.keyboard.press('Tab');
      await notch.evaluate(n=>n.focus({preventScroll:true}));
      await p.keyboard.press('Home');await visibleStop(p,id,.5,viewport.height);
      if(mode==='burette'){
        await sheet.getByRole('button',{name:'New unknown',exact:true}).tap();
        assert.equal(await sheet.getByRole('cell',{name:'0.10',exact:true}).count(),0);
      }else assert.ok(await stage.getByText('5.3',{exact:true}).isVisible());
      assert.ok((await notch.boundingBox()).y>b.y+100);
    }else{
      await launcher.tap();await visibleStop(p,id,.94,viewport.height);
      await notch.evaluate(n=>n.focus({preventScroll:true}));
      await p.keyboard.press('Home');await visibleStop(p,id,.5,viewport.height);
    }
    const target={x:Math.round(viewport.width/2),y:Math.round(compact.y/2)};
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.matches('dialog:modal'),target),true);
    await p.touchscreen.tap(target.x,target.y);await sheet.waitFor({state:'hidden'});
    assert.equal(await p.locator('dialog:modal').count(),0);
    await launcher.tap();await visibleStop(p,id,.5,viewport.height);
    await p.evaluate(()=>location.hash='buffers');await p.waitForURL('**/#buffers');
    await p.locator('.ui-persistent-launcher').waitFor();
    assert.equal(await p.locator('#'+id).count(),0);
    assert.equal(await p.locator('dialog:modal').count(),0);
    assert.equal(await p.locator('html.ui-locked').count(),0);
    await launcher.waitFor({state:'detached'});
    await p.locator('main.'+selector[mode]+'[hidden]').dispatchEvent('arsenal-sim-open-controls');
    assert.equal(await p.locator('dialog:modal').count(),0,'a stale mode event cannot re-open an orphaned overlay');
    testlog('PASS',mode,viewport.width,viewport.height,'native modal, half/full, trusted drag, backdrop, stage, data, memory, focus and mode change');
  }
  assert.deepEqual(errors,[]);
  await p.close();
}
async function fallback(layout,viewport,surface){
  const phone=surface==='phone';
  const ctx=await context(layout,viewport,phone,surface==='tablet');
  try{
    const p=await ctx.newPage();p.setDefaultTimeout(30000);
    for(const mode of ['burette','salts']){
      await goto(p,layout,mode);
      if(phone)await p.locator('.app-deck-tab').filter({hasText:'Controls'}).tap();
      const aside=p.locator('main.'+selector[mode]+':not([hidden]) > aside.side');
      await aside.getByRole('heading',{name:heading[mode],exact:true}).waitFor();
      assert.equal(await p.locator('html').getAttribute('data-surface'),surface);
      assert.equal(await p.locator('[id^="acidbase-"][id$="-controls"]').count(),0);
      if(phone)assert.equal(await p.locator('.app-deck-cap').count(),1);
    }
    testlog('PASS unchanged',layout,viewport.width,viewport.height);
  }finally{await ctx.close();}
}
async function context(layout,viewport,phone,tablet=false){
 const ctx=await browser.newContext({...(phone?devices['iPhone 13']:tablet?devices['iPad (gen 7)']:{}),viewport,screen:viewport,deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.addInitScript(layout=>localStorage.setItem('arsenal-layout',JSON.stringify(layout)),layout);
 return ctx;
}
try{
 for(const viewport of [{width:390,height:844},{width:667,height:375}]){
   const ctx=await context('next',viewport,true);
   try{await nativeCase(ctx,viewport,viewport.width===390);}finally{await ctx.close();}
 }
 await fallback('next',{width:820,height:1180},'tablet');
 await fallback('next',{width:1280,height:900},'desktop');
}finally{await browser.close();}
