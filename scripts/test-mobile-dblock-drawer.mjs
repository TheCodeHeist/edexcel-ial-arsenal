// Actual d-Block route smoke test. See docs/dblock-mobile-drawer.md for setup.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const site=new URL(process.env.ARSENAL_URL||'http://127.0.0.1:4321');
assert.ok(site.protocol==='http:'||site.protocol==='https:','ARSENAL_URL must be an HTTP(S) site origin');
const origin=site.origin;
const isSite=url=>new URL(url).origin===origin;
const lab=origin+'/chemistry/d-block-colour-bench/';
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
    await p.goto(lab+'#explore',{waitUntil:'domcontentloaded'});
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
    const compact=Math.round(measure[0]*.5)+4;
    const expanded=Math.min(Math.round(measure[0]*.94),measure[0]-8-(insets?.bottom??0)-Math.max(16,(insets?.top??0)+4))+4;
    await rest(p,dockBox.height);
    await sheet.tap();await rest(p,expanded);await sameStage();
    assert.equal(await state(p,'stock'),null,'opening never writes a preference');
    await notebook.tap();await rest(p,compact);await sameStage();
    assert.equal(await state(p,'notebook'),null);
    await sheet.tap();await rest(p,expanded);
    const n=await box(notch), x=Math.round(n.x+n.width/2), y=Math.round(n.y+n.height/2);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+23}]});
    await p.waitForFunction(()=>document.querySelector('.group-shell').hasAttribute('data-moving'));
    const moving=()=>shell.evaluate(el=>[el.style.width,el.style.height,el.style.bottom]);
    const fixedPlane=await moving();
    for(const distance of [.23,.39,.54,.69,.84].map(f=>Math.round((expanded-compact)*f))){
      // Deliberately slow pull to compact. The real engine correctly closes
      // a high-velocity downward flick rather than forcing a compact stop.
      await p.waitForTimeout(120);
      const old=await shell.evaluate(el=>el.style.clipPath);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+distance}]});
      await p.waitForFunction(before=>document.querySelector('.group-shell').style.clipPath!==before,old);
      assert.deepEqual(await moving(),fixedPlane);await sameStage();
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await rest(p,compact);
    assert.equal(await state(p,'stock'),'compact');
    assert.equal(await state(p,'notebook'),null);
    await stockBody.evaluate(el=>{el.scrollTop=56});
    const stockPlace=await scrollTop(stockBody);
    assert.ok(stockPlace>0);
    await notebook.tap();await rest(p,compact);
    await sheet.tap();await rest(p,compact);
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
    await notebook.tap();await rest(p,compact);
    const reading=await noteBody.evaluate(el=>{el.scrollTop=72;return el.scrollTop});
    if(full)assert.equal(reading,72,'actual accumulated Notebook can scroll');
    await sheet.tap();await rest(p,compact);
    await notebook.tap();await rest(p,compact);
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
    await sheet.tap();await rest(p,compact);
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
      // Native tools are unchanged and stay above a nonmodal group.
      await sheet.tap();await rest(p,compact);
      const more=label(top,'Tools and settings');
      await more.tap();
      let tools=p.getByRole('dialog',{name:'Tools and settings',exact:true});
      await tools.waitFor();
      assert.ok(await tools.evaluate(el=>el.matches('dialog:modal')));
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
      await p.getByRole('dialog',{name:'Tools and settings',exact:true}).getByRole('button',{name:/Quick Search/}).tap();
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
    await sheet.tap();await rest(p,compact);
    await notebook.tap();await rest(p,expanded);
    assert.equal(await state(p,'stock'),'compact');
    assert.equal(await state(p,'notebook'),'expanded');
    assert.deepEqual(errors,[]);
    console.log('d-Block',width,height,'last bench reaction, pane & Atlas reading, keyboard focus, independent reload preferences: PASS');
  } finally {await p.close()}
}

async function legacy(width,height,layout,desktop=false){
  const {p,errors}=await page(width,height,layout,{desktop,motion:'reduce'});
  try{
    await p.goto(lab+'#explore',{waitUntil:'domcontentloaded'});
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
  if(process.env.ARSENAL_CASE==='landscape')await checkMobile(667,375,{insets:{top:24,right:13,bottom:16,left:39}});
  else if(process.env.ARSENAL_CASE==='narrow-legacy'){
    await checkMobile(320,568,{motion:'reduce'});
    await legacy(390,844,'classic');
    await legacy(1220,900,'next',true);
  }else{
    await checkMobile(390,844,{full:true,motion:'reduce'});
    await checkMobile(667,375,{insets:{top:24,right:13,bottom:16,left:39}});
    await checkMobile(320,568,{motion:'reduce'});
    await legacy(390,844,'classic');
    await legacy(1220,900,'next',true);
  }
}finally{await browser.close();}
