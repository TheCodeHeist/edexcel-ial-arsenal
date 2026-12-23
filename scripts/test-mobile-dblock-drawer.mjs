// Actual d-Block route smoke test. See docs/dblock-mobile-drawer.md for setup.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const site=new URL(process.env.ARSENAL_URL||'http://127.0.0.1:4321');
assert.ok(site.protocol==='http:'||site.protocol==='https:','ARSENAL_URL must be an HTTP(S) site origin');
const origin=site.origin;
const isSite=url=>new URL(url).origin===origin;
const lab=(layout)=>origin+(layout==='next'?'/next':'')+'/chemistry/d-block-colour-bench/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl']});
const label=(s,v)=>s.getByRole('button',{name:v,exact:true});
const box=loc=>loc.boundingBox();
const near=(a,b,n)=>assert.ok(Math.abs(a-b)<1.25,`${n}: ${a} vs ${b}`);
async function page(width,height,layout,{desktop=false,motion='no-preference'}={}){
  const p=await browser.newPage({...(desktop?{}:devices['iPhone 13']),viewport:{width,height},screen:{width,height},reducedMotion:motion,serviceWorkers:'block'});
  p.setDefaultTimeout(10000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{
    if(r.status()>=400&&!/^\/_vercel\/(insights|speed-insights)\/script\.js$/.test(new URL(r.url()).pathname)&&isSite(r.url())&&['script','stylesheet'].includes(r.request().resourceType()))errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  await p.route('**/*',route=>isSite(route.request().url())?route.continue():route.abort());
  await p.addInitScript(()=>{
    const hideToolbar=()=>{const bar=document.querySelector('astro-dev-toolbar');if(bar)bar.style.display='none';};
    const observer=new MutationObserver(hideToolbar); observer.observe(document,{childList:true,subtree:true});
  });
  await p.addInitScript(layout=>localStorage.setItem('arsenal-layout',JSON.stringify(layout)),layout);
  return {p,errors};
}
async function rest(p,height){
  try{
    await p.waitForFunction(wanted=>{
      const el=document.querySelector('.group-shell');
      return el&&!el.hasAttribute('data-moving')&&Math.abs(el.getBoundingClientRect().height-wanted)<1;
    },height);
  }catch(error){
    console.error('drawer did not settle at',height,await p.locator('.group-shell').evaluate(el=>[el.getBoundingClientRect().toJSON(),el.outerHTML.slice(0,260)]));
    throw error;
  }
  await p.locator('.group-shell').evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)));
}
const state=(p,pane)=>p.evaluate(pane=>JSON.parse(localStorage.getItem('arsenal-drawer-snap:d-block-colour-bench:'+pane)),pane);
const scrollTop=loc=>loc.evaluate(el=>el.scrollTop);
const noOverlay=(p)=>p.locator('dialog:modal,.ui-popover:popover-open').count();
async function exactFocus(locator){await locator.evaluate(el=>{if(el!==document.activeElement)throw new Error('focus did not land on '+el.textContent)})}
async function nativeHit(loc,vertical=.5){
  return loc.evaluate((el,v)=>{
    const b=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height*v));
  },vertical);
}
async function checkMobile(width,height,{motion='no-preference',insets,full=false}={}){
  const {p,errors}=await page(width,height,'next',{motion});
  try{
    const cdp=await p.context().newCDPSession(p);
    if(insets)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
    await p.goto(lab('next')+'#explore',{waitUntil:'domcontentloaded'});
    const dock=p.locator('.dblock-bench-dock'), rail=dock.locator('.group-rail'), shell=dock.locator('.group-shell');
    const panes=dock.locator('.group-pane'), sheet=label(rail,'Stock'), notebook=label(rail,'Notebook');
    const stockBody=panes.first(), noteBody=panes.last(), notch=shell.locator('.ui-notch');
    await sheet.waitFor({timeout:35000});
    for(const launcher of [sheet,notebook]){
      const icon=launcher.locator('svg');
      assert.equal(await icon.count(),1,'launcher has one visible library icon');
      assert.equal(await icon.getAttribute('aria-hidden'),'true','launcher text provides the accessible name');
      assert.equal(await icon.getAttribute('focusable'),'false');
      assert.ok((await icon.locator('path').getAttribute('d'))?.length,'library icon has a real path');
      near((await box(icon)).width,18,'launcher icon width');
    }
    const measure=await p.evaluate(()=>[document.documentElement.clientHeight,window.visualViewport.width,document.documentElement.dataset.surface]);
    assert.equal(measure[2],'phone');
    near(measure[1],width,'visual viewport width');
    const book=p.locator('main.layout:not([hidden])'), stage=book.locator('.stage'), tile=stage.locator('.tile'), canvas=tile.locator('canvas');
    const undo=label(stage,'Undo'), fresh=label(stage,'Fresh tube');
    for(const action of [undo,fresh]){
      assert.equal(await action.count(),1);
      const glyph=action.locator('svg path');
      assert.ok(await glyph.isVisible(),'the accepted shared glyph is rendered');
      assert.ok((await glyph.getAttribute('d'))?.length,'visible glyph has a real path');
      near((await box(action)).width,44,'stage action target width');
    }
    assert.equal(await book.getAttribute('data-app-workspace-manual'),'');
    assert.equal(await p.locator('html[data-app-workspace]').count(),0,'legacy workspace scanner is off only for owned mode');
    assert.equal(await p.locator('.app-deck-bar').count(),0);
    assert.equal(await book.locator(':scope > .stage').count(),1);
    assert.equal(await book.locator(':scope > .shelf, :scope > .nb').count(),0);
    // The shared site boot intentionally scales/rises .layout > .panel.
    // Measure the stable bench only after that independent initial animation.
    await p.waitForFunction(()=>!document.documentElement.classList.contains('booting'));
    await p.evaluate(()=>document.fonts.ready);
    await stage.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
    const dockBox=await box(rail), stageBox=await box(stage), testTube=await box(tile), canvasBox=await box(canvas);
    const sameStage=async()=>{
      assert.deepEqual(await box(stage),stageBox,'stage stays stationary');
      assert.deepEqual(await box(tile),testTube,'tile stays stationary');
      assert.deepEqual(await box(canvas),canvasBox,'canvas stays stationary');
      assert.deepEqual(await box(rail),dockBox,'same physical dock');
    };
    near(dockBox.x+dockBox.width/2,width/2,'centered dock');
    if(insets && process.env.ARSENAL_CASE==='landscape'){
      console.log('landscape metrics',await rail.evaluate(el=>{
        function geometry(n){const cs=getComputedStyle(n);return {rect:n.getBoundingClientRect().toJSON(),tag:n.tagName,cls:n.className,position:cs.position,bottom:cs.bottom,transform:cs.transform,contain:cs.contain,filter:cs.filter,paddingBottom:cs.paddingBottom};}
        const ap=[];for(let a=el;a;a=a.parentElement)ap.push(geometry(a));
        return JSON.stringify({innerWidth,innerHeight,screen:[screen.width,screen.height],clientWidth:document.documentElement.clientWidth,
          clientHeight:document.documentElement.clientHeight,outerHeight,visualViewport:{width:visualViewport.width,height:visualViewport.height,offsetTop:visualViewport.offsetTop,pageTop:visualViewport.pageTop},scrollY,ap});
      }));
    }
    near(height-dockBox.y-dockBox.height,8+(insets?.bottom??0),'dock safe bottom');
    const viewport=measure[0], short=viewport<480, clearance=8+(insets?.bottom??0);
    const stockCompact=Math.round(Math.min(Math.max(short?195:280,viewport*.54),viewport*.67,500))-clearance+4;
    const notebookCompact=Math.round(Math.min(Math.max(short?210:310,viewport*.60),viewport*.67,550))-clearance+4;
    const expanded=Math.min(viewport*.97,viewport-Math.max(0,(insets?.top??0)+4))-clearance+4;
    await rest(p,dockBox.height);
    if(motion==='no-preference'){
      // A real exposed piece of the moving notch must be hit throughout
      // motion. A mathematically clipped plane once clicked the real stage.
      await p.evaluate(()=>{
        window.__movingNotch=[];
        window.addEventListener('pointerup',()=>{
          const start=performance.now();
          const frame=()=>{
            const node=document.querySelector('.group-shell'), grip=node.querySelector('.ui-notch');
            const r=grip.getBoundingClientRect(),b=node.getBoundingClientRect();
            if(node.hasAttribute('data-moving') && b.height>90 && b.top+36<innerHeight){
              const el=document.elementFromPoint(r.x+r.width/2,r.y+18);
              window.__movingNotch.push([performance.now()-start,b.height,grip.contains(el),getComputedStyle(node).clipPath]);
            }
            if(performance.now()-start<550)requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        },{capture:true,once:true});
      });
    }
    await sheet.tap();await rest(p,expanded);await sameStage();
    if(motion==='no-preference'){
      const samples=await p.evaluate(()=>window.__movingNotch);
      assert.ok(samples.length>=4,'multiple live moving frames captured');
      assert.ok(samples.every(x=>x[2]&&x[3]==='none'),JSON.stringify(samples));
      assert.ok(samples.some((x,i)=>i&&x[1]>samples[i-1][1]+1),'actual box grew across moving frames');
    }
    assert.equal(await state(p,'stock'),null,'opening never writes a preference');
    await notebook.tap();await rest(p,notebookCompact);await sameStage();
    assert.equal(await state(p,'notebook'),null);
    await sheet.tap();await rest(p,expanded);
    const n=await box(notch), x=Math.round(n.x+n.width/2), y=Math.round(n.y+n.height/2);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+23}]});
    await p.waitForFunction(()=>document.querySelector('.group-shell').hasAttribute('data-moving'));
    const moving=()=>shell.evaluate(el=>[el.style.width,el.getBoundingClientRect().height,el.style.bottom,getComputedStyle(el).clipPath]);
    const firstMoving=await moving();
    for(const distance of [.23,.39,.54,.69,.84].map(f=>Math.round((expanded-stockCompact)*f))){
      // Deliberately slow pull to compact. The real engine correctly closes
      // a high-velocity downward flick rather than forcing a compact stop.
      await p.waitForTimeout(120);
      const old=(await moving())[1];
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+distance}]});
      await p.waitForFunction(before=>Math.abs(document.querySelector('.group-shell').getBoundingClientRect().height-before)>1,old);
      const live=await moving();
      assert.equal(live[0],firstMoving[0],'drag preserves full reading width');
      assert.equal(live[2],firstMoving[2],'lower lip stays docked');
      assert.equal(live[3],'none','real box, no clipped animation plane');
      assert.ok(await nativeHit(notch),'real notch follows finger and owns touch target');
      await sameStage();
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await rest(p,stockCompact);
    assert.equal(await state(p,'stock'),'compact');
    assert.equal(await state(p,'notebook'),null);
    await stockBody.evaluate(el=>{el.scrollTop=56});
    const stockPlace=await scrollTop(stockBody);
    assert.ok(stockPlace>0);
    await notebook.tap();await rest(p,notebookCompact);
    await sheet.tap();await rest(p,stockCompact);
    assert.equal(await scrollTop(stockBody),stockPlace,'same Stock reading position returns');
    await stockBody.evaluate(el=>{el.scrollTop=el.scrollHeight});
    const zinc=stockBody.getByRole('button',{name:/zinc sulfate/i});
    assert.ok(await nativeHit(zinc,.94),'last zinc row bottom can actually be hit');
    await zinc.tap();await rest(p,dockBox.height);
    assert.match(await stage.locator('.label-chip').innerText(),/Zn/);
    await sameStage();
    console.log('d-Block',width,height,'first heights, native drag, fixed stage, saved Stock, final Zinc physical hit: PASS');

    const air=stage.locator('.reagent[title="shake and leave to stand"]');
    await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    assert.ok(await nativeHit(air,.94),'last bench reagent is not under the dock');
    const journal=p.locator('.dblock-bench-dock .log .entry');
    const count=await journal.count();
    await air.tap();
    await p.waitForFunction(n=>document.querySelectorAll('.dblock-bench-dock .log .entry').length===n+1,count);
    if(full){
      for(let i=0;i<10;i++){await air.tap();await p.waitForFunction(()=>!document.querySelector('.reagent[title="shake and leave to stand"]').disabled);}
    }
    await p.evaluate(()=>window.scrollTo(0,0));
    await notebook.tap();await rest(p,notebookCompact);
    const reading=await noteBody.evaluate(el=>{el.scrollTop=72;return el.scrollTop});
    if(full)assert.equal(reading,72,'actual accumulated Notebook can scroll');
    await sheet.tap();await rest(p,stockCompact);
    await notebook.tap();await rest(p,notebookCompact);
    assert.equal(await scrollTop(noteBody),reading,'Notebook reading survives switching');
    await notch.focus();await notch.press('End');await rest(p,expanded);
    assert.equal(await state(p,'notebook'),'expanded');
    assert.equal(await state(p,'stock'),'compact');
    const visibleReading=await noteBody.evaluate(el=>{el.scrollTop=48;return el.scrollTop});
    if(full)assert.equal(visibleReading,48,'expanded Notebook can still scroll');

    const top=p.locator('header.top');
    // A full-height sheet covers the tabs by design; external route changes
    // must still close it, and the real tab is tappable again at compact.
    await p.evaluate(()=>{location.hash='atlas'});
    await rail.waitFor({state:'hidden'});
    assert.equal(await dock.getAttribute('hidden'),'');
    assert.equal(await p.locator('.atlas-head').isVisible(),true);
    const metal=p.locator('details.metal').first();
    const summary=metal.locator('summary');
    assert.notEqual(await metal.getAttribute('open'),null,'shared Collapsible originally expanded');
    await summary.tap();
    assert.equal(await metal.getAttribute('open'),null,'shared Collapsible actually closes');
    await top.getByRole('tab',{name:'Explore',exact:true}).tap();
    await rail.waitFor({state:'visible'});await rest(p,dockBox.height);
    assert.deepEqual(await box(rail),dockBox,'return keeps the original fixed dock position');
    const returnMotion=await dock.evaluate(el=>getComputedStyle(el).animationName);
    assert.equal(returnMotion,motion==='reduce'?'none':'dblock-dock-return');
    await notebook.tap();await rest(p,expanded);
    assert.equal(await scrollTop(noteBody),visibleReading,'Atlas return preserves Notebook place');
    await sheet.tap();await rest(p,stockCompact);
    await top.getByRole('tab',{name:'Colour atlas',exact:true}).tap();
    await rail.waitFor({state:'hidden'});
    assert.equal(await metal.getAttribute('open'),null,'Atlas remembers the closed metal group');
    await summary.tap();
    assert.notEqual(await metal.getAttribute('open'),null,'shared Collapsible reopens');
    await top.getByRole('tab',{name:'Explore',exact:true}).tap();
    await rail.waitFor({state:'visible'});await rest(p,dockBox.height);
    await notebook.focus();await notebook.press('Enter');await rest(p,expanded);
    await exactFocus(notch);
    await notch.press('Escape');await rest(p,dockBox.height);
    await exactFocus(notebook);

    if(full){
      // Quick Tools remains an anchored action popover above the nonmodal group; Settings and Search retain their own overlays.
      await sheet.tap();await rest(p,stockCompact);
      const more=label(top,'Tools and settings');
      await more.tap();
      let tools=p.locator('.app-quick-tools:popover-open');
      await tools.waitFor();
      assert.ok(await tools.evaluate(el=>el.matches(':popover-open')));
      await tools.getByRole('button',{name:/Settings & Themes/}).tap();
      const settings=p.getByRole('dialog',{name:'Settings and accessibility',exact:true});
      await settings.waitFor();
      assert.ok(await settings.evaluate(el=>el.matches(':popover-open')));
      assert.ok(await settings.getByRole('group',{name:'Site design layout'}).isVisible());
      await p.keyboard.press('Escape');
      await settings.waitFor({state:'hidden'});
      await p.waitForFunction(()=>!document.querySelector('dialog:modal,.ui-popover:popover-open'));
      assert.equal(await sheet.getAttribute('aria-expanded'),'true');
      await more.tap();
      await p.locator('.app-quick-tools:popover-open').getByRole('button',{name:/Quick Search/}).tap();
      const cmd=p.getByRole('dialog',{name:'Search and control centre',exact:true});
      await cmd.waitFor();assert.ok(await cmd.evaluate(el=>el.matches('dialog:modal')));
      const query=cmd.getByRole('combobox',{name:'Search, or type what you want to do',exact:true});
      await query.fill('titration');await exactFocus(query);
      await query.press('Escape');
      assert.equal(await query.inputValue(),'','the first native Escape clears search without closing');
      await query.press('Escape');await cmd.waitFor({state:'hidden'});
      assert.equal(await sheet.getAttribute('aria-expanded'),'true');
      assert.equal(await noOverlay(p),0);
      await sheet.tap();await rest(p,dockBox.height);
      console.log('d-Block',width,height,'native Tools -> Settings / Quick Search + input focus with group open: PASS');
    }
    await p.reload({waitUntil:'domcontentloaded'});
    await sheet.waitFor({timeout:25000});
    await sheet.tap();await rest(p,stockCompact);
    await notebook.tap();await rest(p,expanded);
    assert.equal(await state(p,'stock'),'compact');
    assert.equal(await state(p,'notebook'),'expanded');
    assert.deepEqual(errors,[]);
    console.log('d-Block',width,height,'last bench reaction, pane & Atlas reading, keyboard focus, independent reload preferences: PASS');
  } finally {await p.close()}
}

// Mobile Safari may clip fixed descendants of an overflow:clip ancestor
// at the page's last scroll stop. Check the invariant itself even in Chromium,
// whose paint/hit-testing does not currently reproduce Safari's clipping.
async function checkScrollRail(width,height,insets){
  const {p,errors}=await page(width,height,'next',{motion:'reduce'});
  try{
    const cdp=await p.context().newCDPSession(p);
    if(insets)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
    await p.goto(lab('next')+'#explore',{waitUntil:'domcontentloaded'});
    const rail=p.locator('.dblock-bench-dock .group-rail'), top=p.locator('header.top');
    await rail.waitFor({timeout:35000});
    await p.evaluate(()=>document.fonts.ready);
    const initial=await box(rail);
    for(const mode of ['Explore','Predict','Unknown ion']){
      await top.getByRole('tab',{name:mode,exact:true}).tap();
      await p.evaluate(()=>window.scrollTo(0,0));
      const x=Math.round(width/2), y0=Math.round(height*.77), y1=Math.round(height*.27);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:y0}]});
      for(let i=1;i<=8;i++){
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y0+(y1-y0)*i/8)}]});
        await p.waitForTimeout(25);
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await p.waitForFunction(()=>scrollY>0);
      // Scroll the rest, if any, after a trusted physical swipe.
      await p.waitForTimeout(400);
      await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      await p.waitForFunction(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-1);
      const bounds=await rail.evaluate(el=>{
        const canvas=el.closest('.canvas'), c=canvas.getBoundingClientRect(), r=el.getBoundingClientRect();
        const stage=document.querySelector('main.layout:not([hidden]) .stage').getBoundingClientRect();
        const style=getComputedStyle(canvas);
        return {canvasBottom:c.bottom,railBottom:r.bottom,stageBottom:stage.bottom,
          canvasOverflow:style.overflow, reserve:parseFloat(style.paddingBottom),
          width:document.documentElement.scrollWidth,viewWidth:innerWidth,scrollY};
      });
      assert.equal(bounds.canvasOverflow,'visible',mode+' fixed rail cannot be clipped by the canvas');
      near(bounds.reserve,88+(insets?.bottom??0),mode+' original reserve inside canvas');
      assert.ok(bounds.canvasBottom>=bounds.railBottom,mode+' entire rail remains inside canvas at its last scroll stop');
      assert.ok(bounds.stageBottom<=initial.y,mode+' last stage content remains above rail');
      near(bounds.width,bounds.viewWidth,mode+' no page width bleed');
      assert.deepEqual(await box(rail),initial,mode+' fixed rail unchanged at bottom');
      for(const name of ['Stock','Notebook']){
        const btn=label(rail,name);
        assert.ok(await nativeHit(btn),mode+' bottom '+name+' remains hittable');
        await btn.tap();assert.equal(await btn.getAttribute('aria-expanded'),'true');
        await btn.tap();assert.equal(await btn.getAttribute('aria-expanded'),'false');
        assert.deepEqual(await box(rail),initial);
      }
      await p.evaluate(()=>window.scrollTo(0,0));
    }
    await top.getByRole('tab',{name:'Colour atlas',exact:true}).tap();
    await rail.waitFor({state:'hidden'});
    assert.equal(await p.locator('.canvas').evaluate(el=>getComputedStyle(el).overflow),'clip','Atlas keeps the standard canvas clip');
    assert.deepEqual(errors,[]);
    console.log('d-Block',width,height,'all three bench modes bottom scroll, fixed rail hit/clip, Atlas scope: PASS');
  }finally{await p.close()}
}

async function legacy(width,height,layout,desktop=false){
  const {p,errors}=await page(width,height,layout,{desktop,motion:'reduce'});
  try{
    await p.goto(lab(layout)+'#explore',{waitUntil:'domcontentloaded'});
    const work=p.locator('main.layout:not([hidden])');
    await work.waitFor({timeout:25000});
    assert.equal(await work.getAttribute('data-app-workspace-manual'),null);
    assert.equal(await p.locator('.ui-persistent-group').count(),0);
    assert.equal(await work.locator(':scope>.shelf,:scope>.nb').count(),2);
    for(const name of ['Undo','Fresh tube']){
      const action=label(work.locator('.stage'),name);
      assert.equal(await action.count(),1);
      assert.ok(await action.locator('span').isVisible(),'legacy stage actions keep text labels');
      assert.equal(await action.locator('svg').isVisible(),false,'legacy stage icons stay hidden');
    }
    if(desktop)assert.equal(await work.locator(':scope>.shelf').isVisible(),true);
    else {
      const old=p.locator('.app-deck-bar').getByRole('tab',{name:'Stock',exact:true});
      await old.waitFor();await old.tap();
      assert.equal(await p.locator('html').getAttribute('data-app-deck'),'stock');
      assert.equal(await work.locator(':scope>.shelf').isVisible(),true);
    }
    assert.deepEqual(errors,[]);
    console.log('d-Block',layout,width,height,'unchanged original workspace: PASS');
  } finally {await p.close()}
}
try{
  if(process.env.ARSENAL_CASE==='scroll'){
    await checkScrollRail(390,844);
    await checkScrollRail(667,375,{top:24,right:13,bottom:16,left:39});
  }else if(process.env.ARSENAL_CASE==='landscape')await checkMobile(667,375,{insets:{top:24,right:13,bottom:16,left:39}});
  else if(process.env.ARSENAL_CASE==='narrow-legacy'){
    await checkMobile(320,568,{motion:'reduce'});
    await legacy(390,844,'classic');
    await legacy(1220,900,'next',true);
  }else{
    await checkScrollRail(390,844);
    await checkScrollRail(667,375,{top:24,right:13,bottom:16,left:39});
    await checkMobile(390,844,{full:true,motion:'reduce'});
    await checkMobile(667,375,{insets:{top:24,right:13,bottom:16,left:39}});
    await checkMobile(320,568,{motion:'reduce'});
    await legacy(390,844,'classic');
    await legacy(1220,900,'next',true);
  }
}finally{await browser.close();}
