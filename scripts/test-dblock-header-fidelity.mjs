// Actual-route regression for the original phone header/Quick Tools variant.
// ARSENAL_URL=http://localhost:4321 PLAYWRIGHT_MODULE=/path/to/playwright node scripts/test-dblock-header-fidelity.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = process.env.ARSENAL_URL ?? 'http://localhost:4321';
const b = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const near=(a,b,t=1.1)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b} ±${t}`);
const cases = [
  {w:390,h:844,theme:'light',expected:[70,49,304,220.4],deep:true},
  {w:667,h:375,theme:'dark',expected:[313,49,304,220.4]},
  {w:320,h:568,theme:'dark',expected:[8,49,296,220.4]},
  {w:390,h:844,theme:'light',expected:[70,49,304,220.4],reduced:true},
];
function contextOptions({w,h,theme,reduced,desktop}) {
  return {...(!desktop?devices['iPhone 13']:{}),viewport:{width:w,height:h},screen:{width:w,height:h},deviceScaleFactor:1,
    colorScheme:theme,reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'};
}
async function setup(c,layout='next',route='chemistry/d-block-colour-bench/#explore') {
  const ctx=await b.newContext(contextOptions(c));
  await ctx.addInitScript(({layout,theme})=>{localStorage.setItem('arsenal-layout',JSON.stringify(layout));localStorage.setItem('arsenal-mode',JSON.stringify(theme));},{layout,theme:c.theme});
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  if(c.w===667){const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{left:44,right:44,bottom:21}});}
  await p.goto(base+(layout==='next'?'/next/':'/')+route,{waitUntil:'domcontentloaded',timeout:60000});
  return {ctx,p,errors};
}
async function collect(p,action) {
  await p.evaluate(()=>{
    window.__qframes=[];window.__qepoch=0;
    document.addEventListener('click',()=>{window.__qepoch=performance.now()},{once:true,capture:true});
    const began=performance.now();
    function frame(){
      const e=document.querySelector('.app-quick-tools[data-presentation="lab-quick"]');
      if(window.__qepoch)window.__qframes.push({t:performance.now()-window.__qepoch,
        opacity:e?+getComputedStyle(e).opacity:null,top:e?.getBoundingClientRect().y??null,inert:e?.inert??null,
        closing:e?.hasAttribute('data-closing')??false,anims:e?.getAnimations().map(a=>a.effect?.getTiming())??[]});
      if(performance.now()-began<1500&&(!window.__qepoch||performance.now()-window.__qepoch<280))requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  await action();await p.waitForTimeout(300);
  return p.evaluate(()=>window.__qframes);
}
try{
  for(const c of cases){
    const {ctx,p,errors}=await setup(c);
    try{
      const trigger=p.locator('.top.original-phone-header .app-more-btn');await trigger.waitFor({timeout:60000});
      await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(700);
      const a=await trigger.boundingBox(),cx=a.x+a.width/2,cy=a.y+a.height/2;
      // A real tap just beyond the 36px painted circle still reaches the 44px hit area.
      const target=await p.evaluate(({cx,y})=>!!document.elementFromPoint(cx,y)?.closest('.app-more-btn'),{cx,y:a.y-3});
      assert.ok(target,'top edge of the invisible hit area');
      const pop=p.locator('.app-quick-tools');
      const opened=await collect(p,()=>p.touchscreen.tap(cx,a.y-3));
      await pop.waitFor();assert.equal(await pop.getAttribute('data-presentation'),'lab-quick');
      assert.ok(await pop.evaluate(e=>e.matches(':popover-open')&&!e.hasAttribute('data-sheet')));
      const r=await pop.boundingBox();[r.x,r.y,r.width,r.height].forEach((n,i)=>near(n,c.expected[i],1.5));
      near(r.x+r.width,a.x+a.width);near(r.y,a.y+a.height+7);
      assert.match(await pop.evaluate(e=>getComputedStyle(e).boxShadow),/0px 10px 30px -14px/);
      assert.ok(await pop.getByRole('button',{name:/^Ask Kernel AI/}).evaluate(e=>e===document.activeElement&&!e.matches(':focus-visible')));
      for(const action of await pop.locator('.app-action-row,.kx-else-go').all())assert.ok((await action.boundingBox()).height>=44);
      if(c.reduced)assert.ok(!opened.some(x=>x.anims.length),'reduced entry has no animations');
      else assert.ok(opened.some(x=>x.anims.some(a=>a.duration===150&&a.easing==='ease')&&x.opacity>0&&x.opacity<1),'painted 150ms entry');
      const closed=await collect(p,()=>p.touchscreen.tap(cx,cy));
      if(c.reduced)assert.ok(!closed.some(x=>x.anims.length),'reduced exit has no animations');
      else {
        assert.ok(closed.some(x=>x.closing&&x.inert&&x.opacity>0&&x.opacity<1&&x.anims.some(a=>a.duration===150&&a.easing==='ease')),'painted inert 150ms exit');
        const invisible=closed.find(x=>x.opacity===null||x.opacity<=.01);
        assert.ok(invisible&&invisible.t>=120&&invisible.t<260,JSON.stringify(closed));
        console.log('PASS motion',c.w,c.h,'close invisible at',Math.round(invisible.t),'ms');
      }
      await pop.waitFor({state:'hidden'});assert.equal(await trigger.getAttribute('aria-expanded'),'false');
      assert.ok(await trigger.evaluate(e=>e===document.activeElement&&!e.matches(':focus-visible')));
      // Keyboard opening/closing and focus return still work.
      await trigger.focus();await p.keyboard.press('Enter');await pop.waitFor();
      assert.ok(await pop.getByRole('button',{name:/^Ask Kernel AI/}).evaluate(e=>e===document.activeElement));
      await p.keyboard.press('Escape');await pop.waitFor({state:'hidden'});
      assert.ok(await trigger.evaluate(e=>e===document.activeElement));
      // Rapid retoggle cancels the old close; it cannot release the new instance or leave a stale overlay.
      await p.touchscreen.tap(cx,cy);await pop.waitFor();await p.touchscreen.tap(cx,cy);await p.waitForTimeout(15);
      await p.touchscreen.tap(cx,cy);await p.waitForTimeout(280);
      assert.equal(await trigger.getAttribute('aria-expanded'),'true');assert.equal(await p.locator('.app-quick-tools:popover-open').count(),1);
      await p.locator('.top h1').tap();await pop.waitFor({state:'hidden'});
      if(c.w===667){
        // A trusted unobscured tab gesture both dismisses the card and picks a new mode exactly once.
        await trigger.tap();await pop.waitFor();
        await p.getByRole('tab',{name:'Predict'}).tap();await pop.waitFor({state:'hidden'});
        assert.equal(await p.getByRole('tab',{name:'Predict'}).getAttribute('aria-selected'),'true');
      }
      if(c.deep){
        for(const [name,target] of [
          [/^Quick Search/,p.getByRole('dialog',{name:'Search and control centre',exact:true})],
          [/^Formula & Data Booklet/,p.getByRole('dialog',{name:'Edexcel IAL Formula and Data Booklet',exact:true})],
          [/^Settings & Themes/,p.locator('.perf-pop[data-open]').first()],
        ]){
          await trigger.tap();await pop.waitFor();await pop.getByRole('button',{name}).tap();
          await pop.waitFor({state:'hidden'});await target.waitFor();assert.equal(await p.locator('.app-quick-tools:popover-open').count(),0);
          await p.keyboard.press('Escape');await target.waitFor({state:'hidden'});console.log('PASS handoff',name);
        }
        await trigger.tap();await pop.waitFor();await pop.getByRole('button',{name:'Copy this for Claude, ChatGPT or Gemini'}).tap();
        const copy=p.locator('.kx-else-card[data-open]');await copy.waitFor();
        await p.keyboard.press('Escape');await copy.waitFor({state:'detached'});assert.ok(await pop.isVisible());
        for(let i=0;i<3&&await pop.isVisible();i++){await p.keyboard.press('Escape');await p.waitForTimeout(180);}
        await pop.waitFor({state:'hidden'});console.log('PASS nested copy then parent Escape');
        await trigger.tap();await pop.waitFor();await pop.getByRole('button',{name:/^Ask Kernel AI/}).tap();
        await pop.waitFor({state:'hidden'});const close=p.locator('#kernel-panel.open .kx-head button[aria-label="Close Kernel"]');await close.waitFor();
        assert.ok(await close.evaluate(e=>e===document.activeElement));await close.tap();await p.locator('#kernel-panel.open').waitFor({state:'hidden'});
        await p.waitForFunction(()=>document.querySelector('.app-more-btn')===document.activeElement);console.log('PASS Kernel focus return');
      }
      assert.deepEqual(errors,[]);console.log('PASS d-Block',c.w,c.h,c.theme,c.reduced?'reduced':'motion',JSON.stringify(r));
    }finally{await ctx.close();}
  }
  // Guard the rollout: the generic lab's anchored card and Classic native sheet remain default.
  {
    const {ctx,p,errors}=await setup({w:390,h:844,theme:'light'},'next','chemistry/kinetics-lab/#collide');
    try{
      const trigger=p.locator('.app-more-btn');await trigger.waitFor({timeout:60000});await trigger.tap();
      const pop=p.locator('.app-quick-tools[data-open]');await pop.waitFor();assert.equal(await pop.getAttribute('data-presentation'),null);
      assert.equal(await p.locator('.original-phone-header').count(),0);await trigger.tap();await pop.waitFor({state:'hidden'});assert.deepEqual(errors,[]);
      console.log('PASS other lab unchanged');
    }finally{await ctx.close();}
  }
  {
    const {ctx,p,errors}=await setup({w:390,h:844,theme:'dark'},'classic');
    try{
      const trigger=p.locator('.app-more-btn');await trigger.waitFor({timeout:60000});await trigger.tap();
      const dialog=p.getByRole('dialog',{name:'Tools and settings',exact:true});await dialog.waitFor();
      assert.equal(await p.locator('.app-quick-tools').count(),0);assert.equal(await p.locator('.original-phone-header').count(),0);
      await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.deepEqual(errors,[]);console.log('PASS Classic native');
    }finally{await ctx.close();}
  }
  {
    const {ctx,p,errors}=await setup({w:1100,h:800,theme:'light',desktop:true});
    try{
      await p.locator('#lab-h').waitFor({timeout:60000});assert.equal(await p.locator('.app-more-btn,.original-phone-header').count(),0);
      assert.deepEqual(errors,[]);console.log('PASS wider layout unchanged');
    }finally{await ctx.close();}
  }
}finally{await b.close();}
