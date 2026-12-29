// Run with a built or dev site and an external Playwright install (see drawer.md).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.argv[2] || process.env.ARSENAL_URL || 'http://localhost:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl']});
const portrait={width:390,height:844}, landscape={width:667,height:375};
const notch={top:47,bottom:34,left:0,right:0}, landscapeInsets={top:0,bottom:21,left:39,right:13};
const clear={top:0,bottom:0,left:0,right:0};
const paths=[
  ['/chemistry/kinetics-lab/#measure', '.group-shell', '.group-rail button:first-child',4],
  ['/maths/stats-lab/#prob', '.ui-persistent', '.ui-persistent-launcher',4],
];
const state=(page,selector)=>page.evaluate(sel=>{
  const node=document.querySelector(sel), header=document.querySelector('header.top');
  const modes=header.querySelector('.app-mode-pill'), tools=header.querySelector('.app-more-btn');
  const m=n=>n.getBoundingClientRect(), hit=n=>{const r=m(n);return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));};
  const b=m(node), stage=document.querySelector('.layout:not([hidden]) > .stage');
  const r=stage&&m(stage);
  const lowestHeaderTarget=Math.max(...[...header.querySelectorAll('button, a.home-link')].filter(x=>!x.closest('dialog')&&m(x).height>0).map(x=>m(x).bottom));
  const toolsCentre=m(tools).x+m(tools).width/2;
  const toolsOnScreen=toolsCentre>0&&toolsCentre<(visualViewport?.width??innerWidth);
  return {top:b.top,height:b.height,headerBottom:m(header).bottom,lowestHeaderTarget,mode:hit(modes),tools:hit(tools),toolsOnScreen,stage:r?[r.x,r.y,r.width]:null};
},selector);
const settled=(page,selector)=>page.waitForFunction(s=>!document.querySelector(s).hasAttribute('data-moving'),selector);
// Page entry itself can still be settling by a fractional CSS pixel.
const sameStage=(actual,expected)=>assert.ok(actual?.length===expected?.length&&actual.every((v,i)=>Math.abs(v-expected[i])<1),
  'drawer does not resize or shift the working stage');
async function check([path,selector,trigger,lip],size,insets) {
  const context=await browser.newContext({...devices['iPhone 13'],viewport:size,screen:size,deviceScaleFactor:1,serviceWorkers:'block'});
  try{
    await context.addInitScript(()=>localStorage.setItem('arsenal-layout',JSON.stringify('next')));
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const cdp=await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
    await page.goto(new URL(path,base).href,{waitUntil:'domcontentloaded',timeout:33000});
    await page.addStyleTag({content:'astro-dev-toolbar{display:none!important}'});
    await page.locator(trigger).tap();
    const grip=page.locator(selector+' .ui-notch');
    await grip.waitFor();
    const exactCompact=Math.round(size.height*.5)+lip;
    // Wait for the initial motion before using the actual keyboard snap.
    await page.waitForFunction(s=>document.querySelector(s)?.getBoundingClientRect().height>100&&!document.querySelector(s).hasAttribute('data-moving'),selector);
    await grip.press('Home');
    await page.waitForFunction(([s,h])=>{
      const n=document.querySelector(s);return !n.hasAttribute('data-moving')&&Math.abs(n.getBoundingClientRect().height-h)<1;
    },[selector,exactCompact]);
    const compact=await state(page,selector);
    assert.equal(compact.height,exactCompact,'standard compact stop preserved');
    const box=await grip.boundingBox(), x=box.x+box.width/2,y=box.y+box.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    for(const dy of [12,26,40,54,68]) {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-dy,id:1}]});
      await page.waitForTimeout(12);
    }
    // A busy lab can paint the last touch a frame or two late.
    await page.waitForFunction(([sel,want])=>{
      const n=document.querySelector(sel), clip=getComputedStyle(n).clipPath.match(/-?[\d.]+px/);
      return Math.abs(n.getBoundingClientRect().top+(clip?parseFloat(clip[0]):0)-want)<3;
    },[selector,compact.top-68],{timeout:3000});
    sameStage((await state(page,selector)).stage,compact.stage);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await settled(page,selector);
    // Explicitly select the high stop whether the incoming swipe was a flick or slow drag.
    await grip.press('End');
    await page.waitForFunction(([s,h])=>{
      const n=document.querySelector(s);return !n.hasAttribute('data-moving')&&n.getBoundingClientRect().height>h+45;
    },[selector,exactCompact]);
    const full=await state(page,selector);
    const naturalTop=size.height-Math.round(size.height*.94)-8-insets.bottom;
    if(insets.top||size.width>size.height||full.lowestHeaderTarget>naturalTop) {
      assert.ok(full.top>=full.headerBottom+3&&full.top<=full.headerBottom+6,'expanded target stops just below the real header');
    }else assert.equal(full.top,naturalTop,'unobstructed portrait keeps its original highest stop');
    if(size.height===960)assert.equal(full.top,naturalTop,'tall unobstructed phone is a real no-op');
    assert.ok(full.mode,'actual Modes tap target is reachable');
    if(compact.toolsOnScreen)assert.ok(compact.tools&&full.tools,'visible Quick Tools remain reachable');
    else assert.ok(!full.toolsOnScreen,'expanding does not change header horizontal positioning');
    sameStage(full.stage,compact.stage);
    await page.locator('.app-mode-pill').tap();
    const overlay=page.getByRole('dialog',{name:/^Switch .* mode$/});
    await overlay.waitFor();
    await overlay.locator('.ui-dialog-box').evaluate(async n=>{
      await new Promise(resolve=>requestAnimationFrame(resolve));
      await Promise.allSettled(n.getAnimations().map(a=>a.finished));
    });
    if(process.env.EXPECT_MODAL_FULL==='1')assert.ok((await overlay.locator('.ui-dialog-box').boundingBox()).y<=size.height*.1,'native modal full-first is unchanged');
    await page.keyboard.press('Escape');
    await overlay.waitFor({state:'hidden'});
    console.log('PASS',path,size.width,size.height,'compact',compact.height,'expanded top',Math.round(full.top),'header bottom',Math.round(full.headerBottom),'native Modes reachable');

    if(size.width>size.height){
      const triggerNode=page.locator(trigger);
      if(await triggerNode.getAttribute('aria-expanded')!=='true')await triggerNode.tap();
      await grip.press('End');
      await settled(page,selector);
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:clear});
      await page.setViewportSize(portrait);
      await page.waitForFunction(s=>{
        const n=document.querySelector(s);return !n.hasAttribute('data-moving')&&n.getBoundingClientRect().height>700;
      },selector);
      const rotated=await state(page,selector);
      assert.ok(rotated.mode&&rotated.tools,'header remains usable after rotation');
      const expected=rotated.lowestHeaderTarget>43?rotated.headerBottom+4:43;
      assert.ok(Math.abs(rotated.top-expected)<2,'rotation recalculates the safe portrait stop');
      console.log('PASS rotation',path,Math.round(rotated.top));
    }
  }finally{await context.close();}
}
try{
 for(const path of paths)for(const [v,i] of [[portrait,clear],[{width:390,height:960},clear],[portrait,notch],[landscape,landscapeInsets]])await check(path,v,i);
}finally{await browser.close();}
