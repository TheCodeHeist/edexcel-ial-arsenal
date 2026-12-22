// Test trusted touch in phone Chromium against a running Arsenal development server or build.
// Run: node scripts/test-mobile-star-decision.mjs http://127.0.0.1:4321
// Requires Playwright in scope (or set PLAYWRIGHT_PACKAGE to its absolute installation path).
// Optionally set CHROMIUM_EXECUTABLE and CHROMIUM_DEBUG_PORT for an existing browser installation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

if (!process.argv[2]) throw new Error('Pass the origin of the Arsenal checkout you want to test.');
const target = new URL(process.argv[2]);
if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password
  || target.pathname !== '/' || target.search || target.hash) throw new Error('Provide a plain HTTP(S) origin.');
const base = target.origin;
const require = createRequire(import.meta.url);
const {chromium, devices} = require(process.env.PLAYWRIGHT_PACKAGE ?? 'playwright');
const dev = devices['iPhone 13'];
const box = el => el.boundingBox();
async function stableGeometry(el) {
  // The site's initial page-in animation may still be changing ancestor geometry.
  await el.evaluate(async element => {
    const box = () => JSON.stringify(element.getBoundingClientRect());
    let consecutive = 0, previous = box();
    const end = performance.now() + 3000;
    while (consecutive < 5 && performance.now() < end) {
      await new Promise(requestAnimationFrame);
      const current = box();
      consecutive = current === previous ? consecutive+1 : 0;
      previous = current;
    }
  });
  return box(el);
}
const near = (a,b,desc) => { for (const k of ['x','y','width','height']) assert.ok(Math.abs(a[k]-b[k])<=1.5, desc+' '+k+': '+a[k]+' != '+b[k]); };
const mode = p => p.locator('.top .app-mode-pill');
const drawer = p => p.locator('.sim-standard-drawer .drawer-persistent-sheet');
const pill = p => p.getByRole('button',{name:'Controls',exact:true});
const noX = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth+2);
const settled = async (p,loc) => loc.evaluate(el => Promise.all(el.getAnimations().filter(a => a.playState==='running').map(a=>a.finished.catch(()=>{}))));
async function nativeDrag(p, el, dy) {
  const session = await p.context().newCDPSession(p);
  const h=await box(el), x=Math.round(h.x+h.width/2), y=Math.round(h.y+h.height/2);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=5;i++){
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y+dy*i/5)}]});
    if(i===4) {
      const now = await box(drawer(p));
      assert.ok(dy<0 ? now.y < h.y-10 : now.y > h.y+10, 'Drawer should follow the touch: '+JSON.stringify({h,now,dy}));
    }
    await p.waitForTimeout(28);
  }
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await session.detach();
}
async function ready(p, route, n) {
  await p.goto(base+route,{waitUntil:'domcontentloaded'});
  await p.locator(n).first().waitFor({state:'visible',timeout:15000});
}
async function selectMode(p, name) {
  await mode(p).tap();
  await p.getByRole('dialog',{name:/Switch.+mode/}).getByRole('button',{name,exact:true}).tap();
}
(async()=>{
  const b = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-gl=angle','--use-angle=swiftshader',...(process.env.CHROMIUM_DEBUG_PORT ? [`--remote-debugging-port=${process.env.CHROMIUM_DEBUG_PORT}`] : [])]});
  try {
    for(const [width,height] of [[390,844],[667,375],[320,568]]) {
      const p=await b.newPage({...dev,viewport:{width,height},screen:{width,height}});
      const errors=[];
      p.on('pageerror',e=>errors.push(String(e)));
      await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
      await ready(p,'/maths/decision-lab/#sort','.dec-two:not([hidden]) .dec-board');
      const ds = p.locator('.dec-two:not([hidden]) .stage');
      assert.equal(await p.locator('html').getAttribute('data-surface'),'phone');
      assert.equal(await pill(p).count(),1);
      assert.equal(await p.getByText('Items (comma-separated, up to 14)',{exact:true}).isVisible(),false);
      assert.ok(await p.getByRole('heading',{name:'The rule',exact:true}).isVisible());
      const a=await stableGeometry(ds), pb=await stableGeometry(pill(p));
      await pill(p).tap();
      await drawer(p).waitFor();
      await settled(p,drawer(p));
      near(a,await box(ds),'Decision stage remains stationary');
      near(pb,await box(pill(p)),'Decision pill remains stationary');
      assert.ok(Math.abs(pb.x+pb.width/2-width/2)<2,'Centered Decision Controls');
      assert.equal(await drawer(p).getAttribute('data-dock-snap'),'compact');
      if(width===390){
        await nativeDrag(p,drawer(p).locator('.sheet-grab'),-128);
        await p.waitForFunction(()=>document.querySelector('.sim-standard-drawer .drawer-persistent-sheet').getAttribute('data-dock-snap')==='expanded');
        await settled(p,drawer(p));
        await drawer(p).getByRole('button',{name:'Collapse drawer',exact:true}).tap();
        await settled(p,drawer(p));
      }
      const inp=drawer(p).getByLabel('Items (comma-separated, up to 14)',{exact:true});
      await inp.fill('9, 2, 7');await inp.press('Tab');
      await mode(p).tap();
      assert.equal(await drawer(p).evaluate(el=>el.classList.contains('open')),false);
      const dialog=p.getByRole('dialog',{name:'Switch Decision Lab mode'});
      assert.equal(await dialog.count(),1);
      await dialog.getByRole('button',{name:'Bin packing',exact:true}).tap();
      await p.waitForURL(/#bins$/);
      await pill(p).tap();
      assert.ok(await drawer(p).getByText('Bin capacity').isVisible());
      await p.keyboard.press('Escape');
      assert.equal(await pill(p).evaluate(e=>document.activeElement===e),true);
      // The graph, practice, and route-local input semantics must survive mode changes.
      for(const [hash,heading] of [['trees','Network'],['dijkstra','Network'],['routes','Network'],['cpa','Project'],['lp','Formulation']]) {
        await p.evaluate(h=>location.hash=h,hash);
        await p.waitForFunction(h=>!!document.querySelector('#sim-controls-decision-'+h),hash==='cpa'?'critical':hash==='lp'?'linear':hash);
        await pill(p).tap();
        await drawer(p).getByRole('heading',{name:heading,exact:true}).waitFor({state:'visible'});
        await settled(p,drawer(p));
        if(hash==='lp'){
          const btn=drawer(p).getByRole('button',{name:'+ constraint',exact:true});
          await drawer(p).getByRole('button',{name:'Expand drawer',exact:true}).tap();
          const removers=drawer(p).getByRole('button',{name:'Remove constraint'});
          const before=await removers.count();
          await btn.tap();
          assert.equal(await removers.count(),before+1);
        }
        await p.keyboard.press('Escape');
      }
      await p.evaluate(()=>location.hash='practice');
      await p.locator('main.dec-practice:not([hidden]) .qpanel').waitFor();
      assert.equal(await pill(p).count(),0);
      assert.ok(await noX(p));
      assert.deepEqual(errors,[]);
      console.log('Decision phone',width+'x'+height,'PASS: seven controls, no extra Practice dock, independent stages and mode handoff');
      await p.close();
    }
    for(const [width,height] of [[390,844],[667,375]]) {
      const p=await b.newPage({...dev,viewport:{width,height},screen:{width,height}});
      const errors=[];
      p.on('pageerror',e=>errors.push(String(e)));
      await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
      await ready(p,'/physics/star-lab/#life','.layout.life:not([hidden]) .stage');
      const stage=p.locator('.layout.life:not([hidden]) .stage'), a=await stableGeometry(stage), pb=await stableGeometry(pill(p));
      assert.equal(await pill(p).count(),1);
      await pill(p).tap();
      await drawer(p).waitFor();
      await settled(p,drawer(p));
      near(a,await box(stage),'Life stage remains stationary');
      near(pb,await box(pill(p)),'Life pill remains stationary');
      if(width===390) {
        const edge=drawer(p).getByRole('button',{name:'Scroll right: Mass presets'});
        if(await edge.isVisible() && await edge.isEnabled()) {
          await edge.tap();await p.waitForFunction(()=>document.querySelector('.sim-standard-drawer .presets').scrollLeft>0);
        }
      }
      const target=drawer(p).getByRole('button',{name:'1 M☉',exact:true});
      if(await target.isVisible()) assert.equal(await target.getAttribute('aria-pressed'),'true');
      const label=stage.locator('.label-chip small'), before=await label.textContent();
      await drawer(p).getByRole('slider',{name:/^Mass/}).fill('0.7');
      await p.waitForFunction(before=>document.querySelector('.layout.life .stage .label-chip small').textContent!==before,before);
      await selectMode(p,'Distances');
      await p.waitForURL(/#parallax$/);
      await pill(p).tap();
      await drawer(p).getByRole('combobox',{name:'Star',exact:true}).selectOption('custom');
      assert.ok(await drawer(p).getByRole('slider',{name:/^Distance/}).isVisible());
      await p.keyboard.press('Escape');
      const dist=p.getByRole('tab',{name:'Standard candles',exact:true});
      await dist.tap();
      await p.waitForURL(/#candles$/);
      assert.equal(await pill(p).count(),0);
      await selectMode(p,'Binaries');
      assert.equal(await pill(p).count(),0);
      assert.ok(await p.getByRole('group',{name:'Systems'}).isVisible());
      assert.ok(await noX(p));
      assert.deepEqual(errors,[]);
      console.log('Star phone',width+'x'+height,'PASS: two Controls drawers, distance strip and inline readings');
      await p.close();
    }
    for (const [choice, viewport] of [['classic',{width:390,height:844}],['next',{width:1220,height:850}]]) {
      const p=await b.newPage(choice==='classic'?{...dev,viewport,screen:viewport}:{viewport});
      await p.addInitScript(choice=>localStorage.setItem('arsenal-layout',JSON.stringify(choice)),choice);
      await ready(p,'/maths/decision-lab/#sort','.dec-two:not([hidden]) .dec-board');
      assert.equal(await p.locator('.sim-standard-drawer').count(),0);
      assert.equal(await p.locator('.dec-two:not([hidden]) > .side').getByLabel('Items (comma-separated, up to 14)',{exact:true,includeHidden:true}).count(),1);
      await ready(p,'/physics/star-lab/#life','.layout.life:not([hidden]) .stage');
      assert.equal(await p.locator('.sim-standard-drawer').count(),0);
      assert.equal(await p.locator('.layout.life > .side > [aria-label="Starting mass"]').count(),1);
      console.log('Original inline controls PASS:',choice,viewport.width);
      await p.close();
    }
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
