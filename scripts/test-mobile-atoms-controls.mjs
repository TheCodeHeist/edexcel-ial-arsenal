import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const site=new URL(process.env.ARSENAL_URL||'http://127.0.0.1:4321');
if (!['http:','https:'].includes(site.protocol) || site.username || site.password) throw Error('ARSENAL_URL must be an HTTP(S) site origin');
const {origin}=site;
const run=process.env.ARSENAL_CASE || 'full';
const renderWebGL=['webgl','evidence'].includes(run);
const analytics=new Set(['/_vercel/insights/script.js','/_vercel/speed-insights/script.js']);
const lab=origin+'/chemistry/atoms-bonding-lab/';
const modes=[
  ['shapes','.ab-shapes','Shapes and polarity','Geometry & polarity'],
  ['orbitals','.ab-orbitals','Orbitals','Element and ion selector'],
  ['ie','.ab-ie','Ionisation energy','Explanation'],
  ['lattices','.ab-lattices','Crystal lattices','Structure properties'],
  ['imf','.ab-imf','Intermolecular forces','Explanation'],
  ['massspec','.ab-mass','Mass spectrometer','Ar calculation'],
];
const arg=['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:renderWebGL?arg:['--disable-webgl']});
const box=loc=>loc.boundingBox();
const label=(loc,name)=>loc.getByRole('button',{name,exact:true});
const scopeMem=(p,scope)=>p.evaluate(scope=>JSON.parse(localStorage.getItem('arsenal-drawer-snap:'+encodeURIComponent('atoms:'+scope)+':controls')),scope);
const near=(a,b,n)=>assert.ok(Math.abs(a-b)<1.25,`${n}: ${a} vs ${b}`);
async function idle(page,stage){
  await page.waitForFunction(()=>!document.documentElement.classList.contains('booting'));
  await page.evaluate(()=>document.fonts.ready);
  if(stage)await stage.evaluate(async el=>{
    for(let n=el;n&&n.tagName!=='BODY';n=n.parentElement)
      await Promise.allSettled(n.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished));
  });
}
async function testPage(width,height,layout,{desktop=false,motion='reduce',insets,theme='light'}={}){
  const p=await browser.newPage({...(desktop?{}:devices['iPhone 13']),viewport:{width,height},screen:{width,height},reducedMotion:motion,colorScheme:theme,serviceWorkers:'block'});
  p.setDefaultTimeout(10500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{
    const url=new URL(r.url());
    if(url.origin===origin&&!analytics.has(url.pathname)&&r.status()>=400&&['script','stylesheet'].includes(r.request().resourceType()))
      errors.push(`HTTP ${r.status()} ${r.url()}`);
  });
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const cdp=await p.context().newCDPSession(p);
  if(insets)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
  await p.goto(lab+'#shapes',{waitUntil:'domcontentloaded'});
  return {p,errors,cdp};
}
async function hash(p,scope){
  await p.evaluate(scope=>location.hash=scope,scope);
  await p.waitForFunction(scope=>location.hash==='#'+scope,scope);
}
async function find(p,item){
  const [scope,selector,title,firstPanel]=item;
  const main=p.locator(`main.layout${selector}:not([hidden])`);
  await main.waitFor({timeout:30000});
  const stage=main.locator(':scope>.stage'), rail=main.locator('.ui-persistent-launcher'), shell=main.locator('.ui-persistent'), notch=shell.locator('.ui-notch');
  const pane=main.getByRole('region',{name:title+' controls',exact:true});
  await rail.waitFor({timeout:30000});await idle(p,stage);
  assert.equal(await p.locator('.ui-persistent-launcher').count(),1);
  assert.equal(await main.getAttribute('data-app-workspace-manual'),'');
  assert.equal(await p.locator('html[data-app-workspace]').count(),0);
  assert.equal(await main.locator(':scope>aside.side').count(),0);
  return {scope,main,stage,rail,shell,notch,pane,firstPanel};
}
async function drawn(shell,height){
  await shell.evaluate(async(el,h)=>{
    const t=performance.now();
    while(el.hasAttribute('data-moving') || Math.abs(el.getBoundingClientRect().height-h)>1.1){
      if(performance.now()-t>6000)throw Error('height '+el.getBoundingClientRect().height+', expected '+h+' '+el.className);
      await new Promise(requestAnimationFrame);
    }
    await Promise.allSettled(el.getAnimations().map(a=>a.finished));
  },height);
}
/* The tallest stop: 94% of the screen, but never over the lab header's buttons, plus the 4px lip. */
async function topStop(p,d,m,insets){
  const floor=m.height-8-(insets?.bottom??0), header=await p.locator('header.top').evaluate(e=>[(parseFloat(getComputedStyle(e).top)||0)+e.offsetHeight,
    Math.max(...[...e.querySelectorAll('.top-tools > button, .home-link, .tabs > button')].map(n=>n.getBoundingClientRect().bottom))]);
  const wish=Math.round(m.height*.94), top=floor-wish<header[1]?Math.ceil(header[0])+4:16;
  return Math.min(wish,floor-top)+4;
}
async function metrics(p,d){
  return d.rail.evaluate(el=>{
    const r=el.closest('.ui-persistent-rail').getBoundingClientRect(), area=el.closest('.ui-persistent-area'), a=area?.getBoundingClientRect();
    return {rail:r.toJSON(),area:a?.toJSON(),height:document.documentElement.clientHeight,innerHeight,innerWidth,visibleH:visualViewport.height,visibleW:visualViewport.width};
  });
}
async function open(stageState,height){
  const d=stageState;
  const before=await box(d.stage);
  const render=d.stage.locator('.space canvas');
  const canvas=await render.count()?await box(render):null;
  await d.rail.tap();
  await drawn(d.shell,height);
  assert.equal(await d.rail.getAttribute('aria-expanded'),'true');
  assert.equal((await d.rail.textContent()).trim(),'Controls');
  assert.ok(await d.pane.getByRole('region',{name:d.firstPanel,exact:true}).isVisible(),d.firstPanel+' is really in the drawer');
  assert.equal(await d.pane.locator('.ui-persistent-body').evaluate(el=>getComputedStyle(el).scrollbarWidth),'none');
  assert.deepEqual(await box(d.stage),before,'drawer opening must not move the stage');
  assert.equal(await d.stage.evaluate(el=>getComputedStyle(el).filter),'none');
  if(canvas)assert.deepEqual(await box(render),canvas,'drawer opening must not move the 3D canvas');
}
async function close(d){
  await d.rail.tap();await drawn(d.shell,52);assert.equal(await d.rail.getAttribute('aria-expanded'),'false');
  assert.equal((await d.rail.textContent()).trim(),'Controls');
}
async function assessContent(p,d){
  const {scope,stage,pane}=d;
  if(scope==='shapes'){
    // The merged stage design places its Presets/Builder control below the
    // canvas, not on top of an open sheet. Close it before tapping the stage.
    await close(d);await label(stage,'Pair builder').tap();await d.rail.tap();
    const slider=pane.getByRole('slider',{name:/Bonding pairs/});
    await slider.waitFor();const initial=Number(await slider.inputValue());
    await slider.press(initial>=6?'ArrowLeft':'ArrowRight');
    assert.notEqual(Number(await slider.inputValue()),initial);
    assert.ok(await pane.getByRole('region',{name:'Geometry & polarity'}).isVisible());
    await close(d);await label(stage,'Spec molecules').tap();
    await p.evaluate(()=>window.scrollTo(0,0));await d.rail.tap();
    const chips=stage.getByRole('group',{name:'Choose a molecule'}).getByRole('button');
    assert.equal(await chips.count(),13);
    assert.equal(await pane.getByRole('region',{name:'Electron pair builder'}).count(),0);
  } else if(scope==='orbitals'){
    const quick=pane.getByRole('button',{name:/^Cr/});
    await quick.tap();assert.equal(await pane.getByRole('slider',{name:/Atomic number/}).inputValue(),'24');
    assert.match(await pane.getByRole('region',{name:'Electron configuration'}).textContent(),/Cr/);
  } else if(scope==='ie'){
    await close(d);
    await label(stage,'N → O dip').tap();
    await d.rail.tap();
    assert.match(await pane.getByRole('region',{name:'Explanation'}).textContent(),/Oxygen/);
  } else if(scope==='lattices'){
    await close(d);const sodium=stage.getByRole('button',{name:/Sodium chloride/});await sodium.tap();
    const shear=stage.getByRole('slider',{name:/Apply shear stress/});
    await shear.press('ArrowRight');
    assert.ok(Number(await shear.inputValue())>0);
    await d.rail.tap();assert.match(await pane.getByRole('region',{name:'Structure properties'}).textContent(),/Ionic lattice|Ionic bonding|brittle/i);
  } else if(scope==='imf'){
    await close(d);await label(stage,'Hydrogen bond').tap();await d.rail.tap();
    assert.match(await pane.getByRole('region',{name:'Explanation'}).textContent(),/Hydrogen bonding/i);
    assert.equal(await stage.getByRole('img',{name:/Boiling points/}).count(),1);
  } else if(scope==='massspec'){
    await close(d);await label(stage,'Custom').tap();await d.rail.tap();
    const input=pane.getByRole('slider',{name:/Isotope 1 mass/});const initial=Number(await input.inputValue());
    await input.press(initial>=100?'ArrowLeft':'ArrowRight');
    assert.notEqual(Number(await input.inputValue()),initial);
    assert.ok(await stage.getByRole('img',{name:'Mass spectrum'}).isVisible());
  }
}
async function portrait(){
  const {p,errors}=await testPage(390,844,'next');
  try{
    for(const item of modes){
      const [scope]=item;
      await hash(p,scope);const d=await find(p,item);
      await drawn(d.shell,52);
      assert.equal(await scopeMem(p,scope),null);
      await open(d,426);
      await assessContent(p,d);
      await drawn(d.shell,426);
      if(scope==='shapes'){
        await d.notch.press('End');await drawn(d.shell,797);
        assert.equal(await scopeMem(p,'shapes'),'expanded');
        await d.notch.press('Escape');await drawn(d.shell,52);
        assert.ok(await d.rail.evaluate(el=>el===document.activeElement));
        await d.rail.tap();await drawn(d.shell,797);
      }
      if(scope==='massspec'){
        const details=d.pane.locator('.ui-persistent-body');
        await details.evaluate(el=>{el.scrollTop=el.scrollHeight});
        assert.ok(await details.evaluate(el=>el.scrollTop>0), 'real calculator drawer scrollport');
        const last=d.pane.getByRole('region',{name:'Ar calculation'}).locator('.work .eq').last();
        assert.ok(await last.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height-2))}));
      }
      console.log('Atoms Controls',scope,'PASS real panel content, stable stage, native notch/closed launcher');
      await close(d);
    }
    await hash(p,'shapes');let d=await find(p,modes[0]);
    assert.equal(await scopeMem(p,'shapes'),'expanded');assert.equal(await scopeMem(p,'orbitals'),null);
    // Put Shapes at compact so a real native mode picker can be opened above it.
    await d.rail.tap();await drawn(d.shell,797);
    await d.notch.press('Home');await drawn(d.shell,426);
    await hash(p,'practice');
    await p.locator('main.ab-practice:not([hidden])').waitFor();
    assert.equal(await p.locator('.ui-persistent-launcher').count(),0,'Practice has no Controls launcher');
    assert.equal(await p.locator('main.ab-practice').getAttribute('data-app-workspace-manual'),null);
    await hash(p,'orbitals');
    d=await find(p,modes[1]);assert.equal(await d.rail.getAttribute('aria-expanded'),'false');
    await open(d,426);
    await d.notch.press('End');await drawn(d.shell,797);
    await p.reload({waitUntil:'domcontentloaded'});
    d=await find(p,modes[1]);await open(d,797);
    assert.equal(await scopeMem(p,'shapes'),'compact');assert.equal(await scopeMem(p,'orbitals'),'expanded');
    assert.deepEqual(errors,[]);
    console.log('Atoms 390×844 PASS: six modes, untouched Practice, keyboard and independent saved heights after reload');
  }finally{await p.close()}
}
async function narrowOrLandscape(width,height,{insets}={}){
  const {p,errors,cdp}=await testPage(width,height,'next',{motion:insets?'no-preference':'reduce',insets});
  try{
    const d=await find(p,modes[0]), stageBox=await box(d.stage);
    await drawn(d.shell,52);
    const m=await metrics(p,d);
    near(m.visibleW,width,'visible width');
    const safeGap=height-m.rail.bottom, mid=m.rail.left+m.rail.width/2;
    console.log('Atoms geometry',width,height,'safe gap',safeGap,'mid',mid,'inner',m.innerWidth,m.innerHeight);
    if(insets)console.log('Atoms asymmetric',JSON.stringify(m));
    near(safeGap,8+(insets?.bottom??0),'physical lower margin');
    near(mid,width/2,'visual rail center');
    const compact=Math.round(m.height*.5)+4;
    const expanded=await topStop(p,d,m,insets);
    await open(d,compact);
    const t=await box(d.notch), x=Math.round(t.x+t.width/2), y=Math.round(t.y+t.height/2);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-20}]});
    await p.waitForFunction(()=>document.querySelector('.ui-persistent').hasAttribute('data-moving'));
    const before=await box(d.shell);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-Math.min(y-8,Math.round((expanded-compact)*.72))}]});
    // The panel's real height follows the finger; its width and lower edge stay put above the compact stop.
    await p.waitForFunction(h=>document.querySelector('.ui-persistent').getBoundingClientRect().height>h+10,before.height);
    const held=await box(d.shell);
    near(held.width,before.width,'width while dragged up');near(held.y+held.height,before.y+before.height,'lower edge while dragged up');
    assert.deepEqual(await box(d.stage),stageBox);
    // Rest before letting go: after a flick the browser itself ignores taps for about half a second.
    await p.waitForTimeout(150);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await drawn(d.shell,expanded);
    assert.equal(await scopeMem(p,'shapes'),'expanded');
    // This is a second intentional gesture, not the dragged touch's click.
    await p.waitForTimeout(500);
    assert.ok(await d.rail.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}));
    await close(d);assert.deepEqual(await box(d.stage),stageBox);assert.deepEqual(errors,[]);
    console.log('Atoms',width,height,'PASS native touch follows, stage unchanged');
  }finally{await p.close()}
}
async function overflowProof(){
  const measure=p=>p.evaluate(()=>({
    client:document.documentElement.clientWidth,
    inner:innerWidth,
    visual:visualViewport.width,
    rootScroll:document.documentElement.scrollWidth,
  }));
  for(const [width,height,insets] of [[320,568,undefined],[667,375,{top:24,bottom:16,left:39,right:13}]]){
    const {p,errors}=await testPage(width,height,'next',{insets});
    try{
      for(const item of modes){
        await hash(p,item[0]);const d=await find(p,item);
        const before=await measure(p);
        for(const measured of Object.values(before)) assert.equal(measured,width,'viewport and document fit the phone');
        console.log('Atoms root fits',width,item[0],before.inner,before.rootScroll);
        if(item[0]==='shapes'){
          const row=d.stage.getByRole('group',{name:'Choose a molecule'});
          assert.equal(await row.getByRole('button').count(),13);
          const r=await row.evaluate(el=>({wrap:getComputedStyle(el).flexWrap,rows:new Set([...el.children].map(b=>b.getBoundingClientRect().top)).size,w:el.clientWidth,scroll:el.scrollWidth}));
          assert.equal(r.wrap,'wrap');assert.equal(r.w,r.scroll);
          if(width===320)assert.ok(r.rows>=2);
          console.log('Accepted Shapes wrap',width,JSON.stringify(r));
        }
      }
      assert.deepEqual(errors,[]);
    }finally{await p.close();}
  }
}
async function nativeProof(){
  for(const [layout,showControls] of [['next',false],['next',true]]){
    const {p,errors,cdp}=await testPage(390,844,layout,{motion:'no-preference'});
    try {
      const header=p.locator('.top .app-mode-pill');
      await header.waitFor({timeout:30000});await idle(p);
      if(showControls){const d=await find(p,modes[0]);await open(d,426);}
      await p.evaluate(()=>{
        window.nativeProof=[];
        for(const type of ['pointerdown','pointerup','touchstart','touchend','click'])document.addEventListener(type,e=>{
          const t=e.target.closest?.('button,[role=button],dialog');
          window.nativeProof.push([e.type,t?.textContent?.trim().slice(0,36),e.target.className,e.isTrusted,e.defaultPrevented]);
        },true);
      });
      await header.tap();
      const dlg=p.getByRole('dialog',{name:'Switch Atoms & Bonding Lab mode',exact:true}), frame=dlg.locator('.ui-dialog-box');
      await dlg.waitFor();
      const settle=async()=>{
        await frame.evaluate(async el=>{
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          await Promise.allSettled(el.getAnimations().map(a=>a.finished));
        });
      };
      await settle();
      const item=label(dlg,'Practice'), notch=dlg.locator('.ui-notch'), n=await box(notch), x=Math.round(n.x+n.width/2), y=Math.round(n.y+n.height/2);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for(const k of [.12,.38,.65,.87]){
        await p.waitForTimeout(50);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y-y*k)}]});
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await settle();
      // In addition to waiting for paint, leave time for Chrome's post-drag
      // synthetic click and pointer suppression to finish.
      await p.waitForTimeout(500);
      const q=await box(item), t={x:Math.round(q.x+q.width/2),y:Math.round(q.y+q.height/2)};
      const before=await item.evaluate(el=>{
        const q=el.getBoundingClientRect();
        return [q.toJSON(),el.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))];
      });
      await p.touchscreen.tap(t.x,t.y);
      await p.waitForTimeout(450);
      const hash=await p.evaluate(()=>location.hash);
      const trace=await p.evaluate(()=>window.nativeProof.slice(-10));
      console.log('Native mode baseline',layout,'Controls open',showControls,'hit',before[1],'mode after touch',hash,'trace',JSON.stringify(trace));
      if(hash!=='#practice'&&await dlg.isVisible()){
        await item.press('Enter');
        await dlg.waitFor({state:'hidden'});
        assert.equal(await p.evaluate(()=>location.hash),'#practice','the native keyboard path is still usable');
      }
      assert.equal(hash,'#practice','a settled full native Mode sheet accepts a trusted Practice tap');
      assert.deepEqual(errors,[]);
    }finally{await p.close();}
  }
}
async function evidence(){
  const dir=process.env.ARSENAL_EVIDENCE_DIR;
  if (!dir) throw Error('Set ARSENAL_EVIDENCE_DIR to save evidence screenshots');
  const target=resolve(dir);
  mkdirSync(target,{recursive:true});
  for(const [w,h,theme,insets] of [
    [390,844,'light',undefined],
    [390,844,'dark',undefined],
    [320,568,'light',undefined],
    [667,375,'dark',{top:24,bottom:16,left:39,right:13}]
  ]){
    const {p,errors}=await testPage(w,h,'next',{theme,insets});
    try{
      const d=await find(p,modes[0]);
      await d.stage.getByRole('group',{name:'Zoom',exact:true}).waitFor({timeout:22000});
      assert.equal(await d.stage.locator('.nogl').count(),0);
      assert.equal(await p.locator('html').getAttribute('data-mode'),theme);
      const canvas=d.stage.locator('.space canvas');
      const savedCanvas=await box(canvas), before=await box(d.shell);
      near(before.x+before.width/2,w/2,'center visible on screenshot');
      near(h-before.y-before.height,8+(insets?.bottom??0),'safe-area visible on screenshot');
      await p.screenshot({path:join(target,`atoms-${theme}-${w}x${h}-closed.png`),scale:'css'});
      await open(d,Math.round(h*.5)+4);
      assert.deepEqual(await box(canvas),savedCanvas);
      const after=await box(d.shell);
      near(after.y+after.height,before.y+before.height+4,'painted shell bottom unchanged while open');
      await p.screenshot({path:join(target,`atoms-${theme}-${w}x${h}-compact.png`),scale:'css'});
      assert.deepEqual(errors,[]);
      console.log('Actual Atoms evidence',theme,w,h,'closed/compact; WebGL renders and canvas and physical dock floor remain fixed',before.y+before.height);
    }finally{await p.close();}
  }
}
async function rendered(){
  for(const mode of modes.filter(m=>m[0]!=='ie')){
    const {p,errors}=await testPage(390,844,'next');
    try{
      await hash(p,mode[0]);const d=await find(p,mode);
      await d.stage.getByRole('group',{name:'Zoom',exact:true}).waitFor({timeout:25000});
      assert.equal(await d.stage.locator('.nogl').count(),0);
      const canvas=d.stage.locator('.space canvas'),before=await box(canvas);
      assert.ok(await canvas.evaluate(el=>{const ctx=el.getContext('webgl2');return !!ctx&&!ctx.isContextLost()}));
      await open(d,426);
      assert.deepEqual(await box(canvas),before,'actual rendered 3D canvas is stationary');
      await close(d);
      await canvas.press('ArrowLeft');
      assert.deepEqual(errors,[]);
      console.log('Atoms rendered WebGL',mode[0],'PASS live context, stationary canvas and keyboard rotation');
    }finally{await p.close();}
  }
}
async function legacy(width,height,layout,desktop=false){
  const {p,errors}=await testPage(width,height,layout,{desktop});
  try{
    const main=p.locator('main.ab-shapes:not([hidden])');await main.waitFor({timeout:30000});
    assert.equal(await main.getAttribute('data-app-workspace-manual'),null);
    assert.equal(await main.locator(':scope>aside.side').count(),1);
    assert.equal(await p.locator('.ui-persistent-launcher').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Atoms legacy',layout,width,height,'PASS original side panel');
  }finally{await p.close()}
}
try {
  switch(run){
    case 'portrait': await portrait();break;
    case 'webgl': await rendered();break;
    case 'native': await nativeProof();break;
    case 'viewport':
      await narrowOrLandscape(320,568);
      await narrowOrLandscape(667,375,{insets:{top:24,bottom:16,left:39,right:13}});
      await overflowProof();break;
    case 'evidence': await evidence();break;
    case 'full':
      await portrait();
      await narrowOrLandscape(320,568);
      await narrowOrLandscape(667,375,{insets:{top:24,bottom:16,left:39,right:13}});
      await overflowProof();
      await legacy(1220,900,'next',true);
      await nativeProof();break;
    default: throw Error('Unknown ARSENAL_CASE: '+run);
  }
} finally{await browser.close()}
