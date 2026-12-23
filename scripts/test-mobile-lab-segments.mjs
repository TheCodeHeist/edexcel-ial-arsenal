// Requires an accessible local dev or compiled site with Playwright.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir,writeFile } from 'node:fs/promises';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||'http://127.0.0.1:4321';
const capture=process.env.ARSENAL_SEG_SCREENSHOTS;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const size=(w,h)=>({width:w,height:h});
const near=(a,b,d=.75)=>Math.abs(a-b)<=d;
const modes=[['catalyst','Reaction'],['collide','Experiment'],['cp','Practical'],['k','Constant']];
const node=(p,name)=>p.locator('.seg[aria-label="'+name+'"]:visible').first();
const items=g=>g.locator(':scope > button');
const goto=(p,layout,hash)=>p.goto(new URL((layout==='next'?'/next':'')+'/chemistry/kinetics-lab/#'+hash,base).href,{waitUntil:'domcontentloaded'});
async function open(p,layout,mode,label) {
  await goto(p,layout,mode);
  const group=node(p,label);
  await group.waitFor();
  await p.evaluate(()=>document.fonts.ready);
  await group.scrollIntoViewIfNeeded();
  return group;
}
async function context({viewport,surface='phone',layout='next',a11y=null,dark=false}){
  const ctx=await browser.newContext({...(surface==='phone'?devices['iPhone 13']:surface==='tablet'?devices['iPad (gen 7)']:{}),
    viewport,screen:viewport,deviceScaleFactor:1,reducedMotion:'no-preference',serviceWorkers:'block'});
  await ctx.addInitScript(({layout,a11y,dark})=>{
    localStorage.setItem('arsenal-layout',JSON.stringify(layout));
    localStorage.setItem('arsenal-mode',JSON.stringify(dark?'dark':'light'));
    if(a11y)localStorage.setItem('arsenal-a11y',JSON.stringify(a11y));
  },{layout,a11y,dark});
  return ctx;
}
async function read(group) {
  return group.evaluate(g=>{
    const r=n=>{const b=n.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};};
    const readVar=(name)=>{
      const swatch=document.createElement('span');swatch.style.color=`var(${name})`;
      g.append(swatch);const value=getComputedStyle(swatch).color;swatch.remove();return value;
    };
    const ink=readVar('--ink'), accent=readVar('--accent');
    const ind=g.querySelector(':scope > .ind'), gRect=r(g);
    const controls=[...g.querySelectorAll(':scope > button')].map(b=>{
      const style=getComputedStyle(b), hit=getComputedStyle(b,'::after'), rect=r(b);
      const text=[...b.querySelectorAll('span')].find(s=>s.getClientRects().length)||b;
      const x=rect.x+rect.w/2,y=rect.y+rect.h/2;
      const topHit=document.elementFromPoint(x,y-21)?.closest('button')===b;
      const bottomHit=document.elementFromPoint(x,y+21)?.closest('button')===b;
      const topClear=document.elementFromPoint(x,y-23)?.closest('button')!==b;
      const bottomClear=document.elementFromPoint(x,y+23)?.closest('button')!==b;
      return{rect,text:text.innerText.trim(),font:style.fontFamily,px:parseFloat(style.fontSize),pad:[style.paddingBlock,style.paddingInline],
        pressed:b.getAttribute('aria-pressed')==='true',hitHeight:parseFloat(hit.height),topHit,bottomHit,topClear,bottomClear};
    });
    return {gRect,ink,accent,fill:ind&&getComputedStyle(ind).backgroundColor, controls, viewport:innerWidth,
      scroll:document.documentElement.scrollWidth,surface:document.documentElement.dataset.surface,ui:document.documentElement.dataset.ui};
  });
}
async function phone(viewport) {
  const ctx=await context({viewport}), p=await ctx.newPage();p.setDefaultTimeout(25000);
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  try{
    const cdp=await ctx.newCDPSession(p);
    if(viewport.width>viewport.height)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,left:39,right:13,bottom:21}});
    for(const [mode,label] of modes){
      const group=await open(p,'next',mode,label);
      const mark=await group.getAttribute('data-density');
      assert.equal(mark,'lab-compact');
      const met=await read(group), labels=met.controls;
      if(capture&&viewport.width===390)await group.screenshot({path:`${capture}/candidate-${mode}.png`});
      assert.equal(met.surface,'phone');assert.equal(met.ui,'flat');
      assert.ok(met.scroll<=met.viewport+1,'there must be no horizontal page bleed');
      assert.ok(near(met.gRect.h,39.5), mode+' compact track: '+met.gRect.h);
      assert.equal(met.ink,met.fill,'the indicator stays neutral');assert.notEqual(met.accent,met.fill);
      for(const b of labels){
        assert.match(b.font,/JetBrains Mono/i);
        assert.ok(near(b.rect.h,31.5),b.text+' visible height '+b.rect.h);
        assert.deepEqual(b.pad,['6px','14px']);
        assert.ok(near(b.hitHeight,44)&&b.rect.w>=43.5,'44px touch box for '+b.text);
        assert.ok(b.topHit&&b.bottomHit&&b.topClear&&b.bottomClear,'actual separate touch edges for '+b.text);
        assert.ok(b.rect.x>=0&&b.rect.x+b.rect.w<=viewport.width);
      }
      for(let i=1;i<labels.length;i++)assert.ok(labels[i].rect.x>=labels[i-1].rect.x+labels[i-1].rect.w-.5,'neighbor segments do not overlap');
      if(labels.every(n=>n.text.length===labels[0].text.length)){
        assert.ok(labels.every(n=>near(n.rect.w,labels[0].rect.w,.1)),mode+' equal text lengths have equal widths');
      }
      if(mode==='cp'||mode==='k')assert.ok(near(met.gRect.x+met.gRect.w/2,(viewport.width+((viewport.width>viewport.height)?26:0))/2,
        (viewport.width>viewport.height)?14:2),'stage selector stays centered');
      // Land within the real 44px touch target but outside the visibly painted button.
      const index=labels.findIndex(b=>!b.pressed), target=labels[index].rect;
      await p.touchscreen.tap(target.x+target.w/2,target.y+target.h/2+21);
      assert.equal(await items(group).nth(index).getAttribute('aria-pressed'),'true');
      const current=(await read(group)).controls[index].rect;
      await p.touchscreen.tap(current.x+current.w/2,current.y+current.h/2-21);
      assert.equal(await items(group).nth(index).getAttribute('aria-pressed'),'true');
      assert.equal(await group.locator(':scope > button[aria-pressed="true"]').count(),1);
      if(mode==='collide'||mode==='catalyst'){
        const stage=p.locator('main:not([hidden]) .stage:visible').first();
        const playback=stage.getByRole('button',{name:/^(Play|Pause)$/}).first();
        await playback.waitFor();
        const before=await playback.innerText();
        await playback.tap();
        assert.notEqual(await playback.innerText(),before,'adjacent stage action goes to its own button');
        assert.equal(await items(group).nth(index).getAttribute('aria-pressed'),'true','adjacent action does not change selection');
      }
      if(mode==='collide'){
        const controls=p.locator('.ui-persistent-group .group-rail:visible').getByRole('button',{name:'Controls',exact:true});
        await controls.tap();
        assert.equal(await controls.getAttribute('aria-expanded'),'true','Controls still opens independently of stage segments');
        await p.locator('.ui-persistent-group .group-shell[aria-hidden="false"]').waitFor();
        await controls.tap();
        assert.equal(await controls.getAttribute('aria-expanded'),'false');
        assert.equal(await items(group).nth(index).getAttribute('aria-pressed'),'true','closing Controls does not alter the stage choice');
      }
      console.log('PASS',mode,viewport.width,viewport.height,met.gRect.h,labels.map(b=>b.text+':'+b.rect.w.toFixed(2)).join(', '));
    }
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
}


async function selectionMotion(p,group,from,to) {
  const mark=await group.evaluate((g,{from,to})=>{
    const buttons=[...g.querySelectorAll(':scope > button')], indicator=g.querySelector(':scope > .ind');
    const mark=[buttons[from],buttons[to]].map(b=>({x:b.offsetLeft,y:b.offsetTop}));
    // Measure the painted indicator in the track coordinate system. The
    // stage text may reflow above it when the chosen simulation mode changes.
    const samples=[];
    const state={samples,stop:false};
    window.arsenalSegMotion=state;
    const start=performance.now();
    function frame(now){
      const css=getComputedStyle(indicator);
      samples.push({x:parseFloat(css.left),y:parseFloat(css.top)});
      if(!state.stop&&now-start<1500)requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return mark;
  },{from,to});
  const r=(await items(group).nth(to).boundingBox());
  await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2+21);
  assert.equal(await items(group).nth(to).getAttribute('aria-pressed'),'true');
  const samples=await p.evaluate(async()=>{
    const state=window.arsenalSegMotion;
    await new Promise(resolve=>setTimeout(resolve,550));
    state.stop=true;
    return state.samples;
  });
  assert.ok(samples.length>3);
  assert.ok(samples.some(f=>near(f.x,mark[1].x,1)&&near(f.y,mark[1].y,1)),'indicator reaches the selected button');
  return {samples,mark};
}
async function expectWrappedIndicator(p,group,met){
  const cs=met.controls;
  assert.equal(cs[0].pressed,true);
  assert.ok(near(cs[0].rect.y,cs[1].rect.y)&&cs[2].rect.y>cs[1].rect.y+30,'fixture contains both a same-row and cross-row choice');
  await p.waitForFunction(()=>!!document.querySelector('.seg[aria-label="Circular motion type"]>.ind[data-placed]:not(.no-anim)'));
  const same=await selectionMotion(p,group,0,1);
  const {samples:xSamples,mark:xMark}=same;
  const minX=Math.min(...xMark.map(m=>m.x))+3,maxX=Math.max(...xMark.map(m=>m.x))-3;
  assert.ok(xSamples.some(f=>f.x>minX&&f.x<maxX&&near(f.y,xMark[0].y,1)),'indicator still glides along the same row');
  const {samples,mark}=await selectionMotion(p,group,1,2);
  assert.ok(samples.every(f=>mark.some(end=>near(f.x,end.x,1)&&near(f.y,end.y,1))),
    'indicator switches rows without travelling diagonally through unrelated segments');
  if(capture){
    await writeFile(`${capture}/wrapped-segment-motion.json`,JSON.stringify({sameRow:same,otherRow:{samples,mark}},null,2));
    await group.screenshot({path:`${capture}/candidate-320-mechanics-wrapped.png`});
  }
}

async function otherLabs(){
  const ctx=await context({viewport:size(320,568)}), p=await ctx.newPage();p.setDefaultTimeout(25000);
  try{
    for(const [path,label,names] of [
      ['/next/maths/stats-lab/#dist','Distribution',['N','B','Po','U']],
      ['/next/maths/mechanics-lab/#circle','Circular motion type',['Vertical Circle','Conical','Banked']],
      ['/next/chemistry/energetics-lab/#entropy','Phase',['Solid','Liquid','Gas','Decomp']],
    ]){
      await p.goto(new URL(path,base).href,{waitUntil:'domcontentloaded'});
      const group=node(p,label);
      await group.waitFor();await p.evaluate(()=>document.fonts.ready);await group.scrollIntoViewIfNeeded();
      const met=await read(group), cs=met.controls;
      assert.deepEqual(cs.map(b=>b.text),names);
      assert.ok(met.scroll<=met.viewport+1,label+' has no page overflow');
      for(let i=0;i<cs.length;i++){
        const b=cs[i];
        assert.ok(b.rect.x>=0&&b.rect.x+b.rect.w<=met.viewport&&b.topHit&&b.bottomHit,label+' each choice stays reachable without covering a row neighbor');
        assert.ok(b.rect.w>=43.5&&b.hitHeight>=43.5);
        if(i>0&&b.rect.y>cs[i-1].rect.y+1){
          assert.ok(b.rect.y+b.rect.h/2-(cs[i-1].rect.y+cs[i-1].rect.h/2)>=43.5,label+' wrapped row touch areas do not overlap');
        }
      }
      if(label==='Circular motion type')await expectWrappedIndicator(p,group,met);
      else {
        const last=cs.at(-1).rect;
        await p.touchscreen.tap(last.x+last.w/2,last.y+last.h/2+21);
      }
      assert.equal(await items(group).last().getAttribute('aria-pressed'),'true');
      assert.equal(await group.locator(':scope > button[aria-pressed="true"]').count(),1);
      console.log('PASS independent lab at 320px',label,'rows',new Set(cs.map(b=>Math.round(b.rect.y))).size);
    }
  }finally{await ctx.close();}
}

async function a11y(viewport){
  const ctx=await context({viewport,a11y:{textSize:150,font:'dyslexia',spacing:'relaxed'},dark:true});
  try{
    const p=await ctx.newPage(), group=await open(p,'next','catalyst','Reaction'), met=await read(group);
    assert.ok(met.scroll<=met.viewport+1);
    for(const view of met.controls){
      assert.match(view.font,/Atkinson Hyperlegible/i);
      assert.ok(view.px>=20);
      assert.ok(view.topHit&&view.bottomHit,'large text remains touchable');
    }
    await items(group).first().focus();
    await p.keyboard.press('ArrowRight');
    assert.equal(await items(group).nth(1).evaluate(n=>document.activeElement===n&&n.matches(':focus-visible')),true);
    await p.keyboard.press('Enter');
    assert.equal(await items(group).nth(1).getAttribute('aria-pressed'),'true');
    console.log('PASS dyslexia typeface, enlarged text, reduced layout width and keyboard');
  }finally{await ctx.close();}
}
async function unaffected(viewport,surface,layout,home=false){
  const ctx=await context({viewport,surface,layout});
  try{
    const p=await ctx.newPage();
    let group;
    if(home){
      await p.goto(new URL('/next/',base).href,{waitUntil:'domcontentloaded'});
      group=p.locator('#all-tools .seg').first();
      await group.waitFor();
      assert.equal(await items(group).count(),5);
    }else group=await open(p,layout,'catalyst','Reaction');
    const met=await read(group);
    assert.equal(met.surface,surface);
    for(const b of met.controls){
      assert.doesNotMatch(b.font,/JetBrains Mono/i);
      assert.ok(Number.isNaN(b.hitHeight));
      if(home)assert.ok(b.rect.h>=43.5,'home still has its normal 44px visible buttons');
    }
    console.log('PASS unchanged',home?'home':layout,surface,viewport.width,viewport.height);
  }finally{await ctx.close();}
}
try{
 if(capture)await mkdir(capture,{recursive:true});
 if(!process.env.ARSENAL_SEG_EXTRA_ONLY){
   for(const viewport of [size(390,844),size(320,568),size(667,375)])await phone(viewport);
   await a11y(size(320,568));
   await unaffected(size(320,568),'phone','next',true);
   await unaffected(size(390,844),'phone','classic');
   await unaffected(size(820,1180),'tablet','next');
   await unaffected(size(1280,900),'desktop','next');
 }
 await otherLabs();
}finally{await browser.close();}
