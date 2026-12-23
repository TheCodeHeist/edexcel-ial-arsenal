// Run against a built site: PLAYWRIGHT_MODULE=/path/to/playwright node scripts/test-phone-drawer-outside.mjs http://127.0.0.1:4321
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||process.env.ARSENAL_URL||'http://127.0.0.1:4321';
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});try{
const specs=[['atoms-bonding-lab','chemistry','shapes','.ui-persistent-launcher'],['kinetics-lab','chemistry','collide','.group-rail button:last-child'],['star-lab','physics','hr','.app-deck-tab:last-child']];
for(const [width,height] of [[390,844],[667,375]]){
 for(const [tool,subject,mode,trigger] of specs){
  const p=await b.newPage({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
  await p.goto(base+'/next/'+subject+'/'+tool+'/#'+mode,{waitUntil:'domcontentloaded'});
  const launcher=p.locator(trigger).first(), prop=tool==='star-lab'?'aria-selected':'aria-expanded';
  const state=async v=>p.waitForFunction(({trigger,prop,v})=>document.querySelector(trigger)?.getAttribute(prop)===String(v),{trigger,prop,v});
  const stage=p.locator('.layout:not([hidden])>.stage:visible').first();
  await launcher.tap();await state(true);
  if(tool==='kinetics-lab'){
   const compare=p.locator('.group-shell').getByRole('button',{name:'Compare a 2nd temperature'});
   await compare.tap();await state(true);assert.equal(await compare.getAttribute('aria-pressed'),'true');
  }
  if(tool==='atoms-bonding-lab'){
   await p.evaluate(()=>{const pop=document.createElement('div');pop.id='outside-real-popover';pop.popover='manual';pop.innerHTML='<button>Dismiss test popover</button>';pop.firstChild.onclick=()=>pop.hidePopover();document.body.append(pop);pop.showPopover();});
   await p.getByRole('button',{name:'Dismiss test popover'}).tap();
   await p.locator('#outside-real-popover:popover-open').waitFor({state:'hidden'});await state(true);
   // A passive native tooltip must not consume the first trusted outside tap.
   await p.evaluate(()=>{const t=document.createElement('span');t.id='outside-passive-tooltip';t.setAttribute('role','tooltip');t.className='ui-tooltip';t.popover='manual';t.textContent='Passive tooltip';t.style.cssText='position:fixed;inset:2px auto auto 2px;pointer-events:none';document.body.appendChild(t);t.showPopover();});
   assert.equal(await p.locator('#outside-passive-tooltip:popover-open').count(),1);
  }
  if(tool==='kinetics-lab'&&width===390){
   const play=stage.locator('.playbtn').first(),initial=await play.innerText();
   // Reach the actual stage control without resting the stage behind the drawer.
   await play.evaluate(e=>e.scrollIntoView({block:'start'}));
   const exposed=await play.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
   if(exposed){
    await play.tap();await state(false);assert.notEqual(await play.innerText(),initial);
    await launcher.tap();await state(true);
   } else {
    // This compact sheet can cover the stage control at the current viewport.
    // Exercise the live stage's event/focus hit area with a visible test button.
    await stage.evaluate(e=>{
     const b=document.createElement('button');b.id='outside-stage-action';b.textContent='Stage action';
     b.style.cssText='position:absolute;top:0;right:0;z-index:1';
     b.onclick=()=>{b.dataset.count=String(Number(b.dataset.count||0)+1);b.focus();};const host=e.querySelector('.stage-head');host.style.position='relative';host.append(b);
    });
    const action=p.locator('#outside-stage-action');await action.tap();await state(false);
    assert.equal(await action.getAttribute('data-count'),'1');assert.ok(await action.evaluate(e=>document.activeElement===e));
    await action.evaluate(e=>e.remove());await launcher.tap();await state(true);
   }
  }
  const label=stage.locator('.stage-head .label-chip').first();
  if(await label.isVisible())await label.tap();
  else await p.locator('h1').first().tap();
  await state(false);
  await launcher.tap();await state(true);
  // Move away and back over the stage. Even a click at the original point
  // cannot turn that completed drag into an outside tap.
  const head=await p.locator('h1').first().boundingBox();
  const x=head.x+Math.min(head.width/2,45),y=head.y+head.height/2;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+32,y,{steps:4});
  await p.mouse.move(x,y,{steps:4});await p.mouse.up();await p.waitForTimeout(130);
  await state(true);
  assert.deepEqual(errors,[]);
  console.log(tool,width,height,'trusted outside closed',tool==='atoms-bonding-lab'?'despite passive tooltip':'');
  await p.close();
 }
}
for(const reduced of ['reduce','no-preference']){
 const p=await b.newPage({...devices['iPhone 13'],viewport:{width:390,height:844},reducedMotion:reduced});
 await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
 await p.goto(base+'/next/chemistry/carbon-alchemy/#lab',{waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:/^Compounds\b/}).first().tap();
 const d=p.locator('dialog[open][data-kind=drawer]');await d.waitFor();await p.waitForTimeout(430);
 await p.touchscreen.tap(4,4);await d.waitFor({state:'hidden'});
 console.log('Carbon native backdrop remains native',reduced);await p.close();
}
const classic=await b.newPage({...devices['iPhone 13'],reducedMotion:'reduce'});
await classic.addInitScript(()=>localStorage.setItem('arsenal-layout','"classic"'));
await classic.goto(base+'/physics/star-lab/#hr',{waitUntil:'domcontentloaded'});
const legacy=classic.getByRole('tab',{name:'Learn',exact:true});
await legacy.tap();assert.equal(await legacy.getAttribute('aria-selected'),'true');
await classic.locator('h1').first().tap();assert.equal(await legacy.getAttribute('aria-selected'),'true');
console.log('Classic legacy outside handling unchanged');await classic.close();
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
