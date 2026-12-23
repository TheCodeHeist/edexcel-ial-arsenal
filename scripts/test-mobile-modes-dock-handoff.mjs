// Use the project's existing Playwright setup with a running dev server or compiled preview.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.argv[2] || process.env.ARSENAL_URL || 'http://localhost:4321';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl']});
const cases = [
  {path:'/next/chemistry/kinetics-lab/#measure', label:'Kinetics Lab', width:390, height:844, group:true, close:'escape'},
  {path:'/next/chemistry/kinetics-lab/#measure', label:'Kinetics Lab', width:667, height:375, group:true, close:'backdrop'},
  {path:'/next/maths/stats-lab/#prob', label:'Stats Lab', width:390, height:844, close:'pick'},
  {path:'/next/chemistry/kinetics-lab/#measure', label:'Kinetics Lab', width:390, height:844, group:true, close:'escape', reduced:true},
];
const measure = (page,group) => page.locator(group?'.group-shell':'.ui-persistent').evaluate(n=>n.getBoundingClientRect().height);
const preferences = page => page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('arsenal-drawer-snap:'))));
async function check(test) {
  const {path,width,height,group,close,reduced}=test, size={width,height};
  const context=await browser.newContext({...devices['iPhone 13'],viewport:size,screen:size,deviceScaleFactor:1,
    reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'});
  try{
    await context.addInitScript(()=>localStorage.setItem('arsenal-layout',JSON.stringify('next')));
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(new URL(path,base).href,{waitUntil:'domcontentloaded',timeout:35000});
    await page.addStyleTag({content:'astro-dev-toolbar{display:none!important}'});
    const areaSelector=group?'.ui-persistent-group':'.ui-persistent-area';
    const triggerSelector=group?'.group-rail button:first-child':'.ui-persistent-launcher';
    const area=page.locator(areaSelector);
    const trigger=page.locator(triggerSelector);
    const modes=page.locator('button.app-mode-pill');
    await trigger.tap();
    await page.waitForFunction(selector=>{
      const n=document.querySelector(selector);
      return n?.getBoundingClientRect().height>100&&!n.hasAttribute('data-moving');
    },group?'.group-shell':'.ui-persistent');
    // Without the separate landscape headroom patch, only a compact drawer leaves Modes reachable.
    if(width>height&&process.env.EXPECT_FULL_DOCK_HANDOFF!=='1'){
      await page.locator('.group-shell .ui-notch').press('Home');
      await page.waitForFunction(h=>{
        const node=document.querySelector('.group-shell');
        return node&&!node.hasAttribute('data-moving')&&Math.abs(node.getBoundingClientRect().height-(Math.round(h*.5)+4))<1;
      },height);
    }
    const openedAt=await measure(page,group);
    const saved=await preferences(page);
    await modes.tap();
    const dialog=page.getByRole('dialog',{name:/^Switch .* mode$/});
    await dialog.waitFor();
    await page.waitForFunction(selectors=>{
      const root=document.querySelector(selectors[0]), trigger=document.querySelector(selectors[1]);
      return root?.inert&&getComputedStyle(root).visibility==='hidden'&&trigger?.ariaExpanded==='false';
    },[areaSelector,triggerSelector]);
    assert.equal(await dialog.evaluate(n=>n.contains(document.activeElement)),true,'native focus stays in Modes');
    const box=dialog.locator('.ui-dialog-box');
    await box.evaluate(async n=>{await new Promise(r=>requestAnimationFrame(r));await Promise.allSettled(n.getAnimations().map(a=>a.finished));});
    const overlay=await box.boundingBox();
    if(process.env.EXPECT_MODAL_FULL==='1')assert.ok(overlay.y<=height*.1,'the approved native full-first snap is untouched');
    await page.evaluate(selector=>{
      const t0=performance.now();
      window.modeDockTrace=[];
      function sample(){
        const n=document.querySelector(selector);
        if(n){
          const style=getComputedStyle(n);
          const a=n.getAnimations().find(a=>a.animationName==='modes-dock-return');
          window.modeDockTrace.push({phase:n.getAttribute('data-modes-dock'),y:n.getBoundingClientRect().y,opacity:Number(style.opacity),
            animation:a?.effect.getTiming().duration??0});
        }
        if(performance.now()-t0<750)requestAnimationFrame(sample);
      }
      sample();
    },areaSelector);
    if(close==='escape')await page.keyboard.press('Escape');
    else if(close==='backdrop'){
      const point=[8,Math.max(1,Math.floor(overlay.y/2))];
      assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.matches('dialog[open]'),point),true);
      await page.touchscreen.tap(...point);
    }else{
      await dialog.getByRole('button',{name:'Correlation',exact:true}).tap();
      await page.waitForURL('**/#corr');
    }
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(selector=>!document.querySelector(selector)?.hasAttribute('data-modes-dock'),areaSelector);
    await trigger.waitFor();
    assert.equal(await trigger.getAttribute('aria-expanded'),'false','no previously open drawer behind the picker');
    assert.equal(await measure(page,group),52);
    assert.deepEqual(await preferences(page),saved,'Modes does not rewrite remembered stops');
    assert.equal(await modes.evaluate(n=>document.activeElement===n),true,'focus returns to Modes');
    const trail=await page.evaluate(()=>window.modeDockTrace);
    const moving=trail.filter(f=>f.animation===360);
    if(reduced)assert.equal(moving.length,0,'no dock rise with reduced motion');
    else{
      assert.ok(moving.length>=3&&moving[0].opacity<.85,'real 360ms closed pill rise/fade');
      assert.ok(moving.at(-1).y<=moving[0].y,'pill rises into place');
    }
    await trigger.tap();
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    await page.waitForFunction(selector=>{
      const n=document.querySelector(selector);
      return n?.getBoundingClientRect().height>100&&!n.hasAttribute('data-moving');
    },group?'.group-shell':'.ui-persistent');
    if(close!=='pick')assert.equal(await measure(page,group),openedAt,'reopened height is remembered');
    // The independent Quick Tools handoff continues to reach a real destination.
    if(width===390&&group&&!reduced){
      await trigger.tap();
      await page.getByRole('button',{name:'Tools and settings',exact:true}).tap();
      const tools=page.getByRole('dialog',{name:'Tools and settings',exact:true});
      await tools.getByRole('button',{name:/quick search/i}).tap();
      await tools.waitFor({state:'hidden'});
      await page.getByRole('dialog',{name:'Search and control centre',exact:true}).waitFor();
      assert.equal(await area.getAttribute('data-modes-dock'),null,'Tools do not activate the Modes-only handoff');
    }
    console.log('PASS',path,width,height,close,reduced?'reduced motion':'normal motion','modal top',Math.round(overlay.y),'dock',openedAt);
  }finally{await context.close();}
}
try{
 for(const test of cases)await check(test);
}finally{await browser.close();}
