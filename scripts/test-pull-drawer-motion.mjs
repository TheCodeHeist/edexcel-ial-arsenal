// Run against the built site. PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-pull-drawer-motion.mjs http://127.0.0.1:4321
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium,devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base=process.argv[2] || process.env.ARSENAL_URL || 'http://127.0.0.1:4321';
const cases=[
  ['chemistry/acid-base-lab/#strength','Controls'],
  ['maths/decision-lab/#lp','Controls'],
  ['maths/graph-lab/#2d','Equations'],
  ['chemistry/kinetics-lab/#collide','Controls'],
  ['physics/circuit-builder/#build','Parts'],
  ['chemistry/carbon-alchemy/#lab','Compounds'],
  ['chemistry/d-block-colour-bench/#explore','Stock'],
];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const near=(a,b,t=1)=>assert.ok(Math.abs(a-b)<=t,`${a} vs ${b}`);
try {
 for(const [width,height,scheme] of [[320,568,'light'],[390,844,'dark'],[667,375,'light']]){
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,colorScheme:scheme,reducedMotion:'no-preference'});
  await page.addInitScript(scheme=>{localStorage.setItem('arsenal-layout','"next"');localStorage.setItem('arsenal-mode',JSON.stringify(scheme));},scheme);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [path,label] of cases){
   await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
   const rail=page.locator('.group-rail:visible'), shell=page.locator('.group-shell:visible'), button=rail.getByRole('button',{name:label,exact:true}), notch=shell.locator('.ui-notch'), body=shell.locator('.group-pane:visible');
   await button.waitFor();await page.waitForTimeout(450);
   const railBox=await rail.boundingBox();assert.equal(railBox.height,52);assert.equal((await button.boundingBox()).height,44);
   const iconBox=await button.locator('svg').boundingBox();assert.equal(iconBox.width,18);
   const read=async()=>shell.evaluate(el=>{const b=el.getBoundingClientRect(),r=el.parentElement.querySelector('.group-rail').getBoundingClientRect(),c=getComputedStyle(el);return {w:b.width,h:b.height,lip:b.bottom-r.bottom,cx:b.x+b.width/2,radius:parseFloat(c.borderRadius),clip:c.clipPath};});
   // The frame itself, not a clipped overlay, changes physical height, width,
   // lower edge and radius together over the reference 360ms.
   await page.evaluate(()=>{const s=document.querySelector('.group-shell');window.__pullFrames=[];window.__stopPull=false;const sample=()=>{const r=s.parentElement.querySelector('.group-rail').getBoundingClientRect(),b=s.getBoundingClientRect(),css=getComputedStyle(s);window.__pullFrames.push([b.width,b.height,b.bottom-r.bottom,parseFloat(css.borderRadius),css.clipPath]);if(!window.__stopPull)requestAnimationFrame(sample)};requestAnimationFrame(sample)});
   await button.tap();await page.waitForTimeout(450);
   const frames=await page.evaluate(()=>{window.__stopPull=true;return window.__pullFrames});
   assert.ok(frames.length>8);assert.ok(frames.every(f=>f[4]==='none'));
   const end=frames.at(-1),start=frames[0];
   assert.ok(frames.some(f=>f[0]>start[0]+3&&f[0]<end[0]-3),'actual intermediate physical widths');
   assert.ok(frames.some(f=>f[2]>.3&&f[2]<3.7),'actual intermediate lower lip');
   near(start[2],0);near(end[2],4,.12);near(start[3],26,.1);near(end[3],24,.1);
   assert.equal(await button.innerText(),label);assert.equal(await button.getAttribute('aria-expanded'),'true');
   await notch.press('Home');await page.waitForTimeout(450);
   const compact=await read(),readingWidth=await body.evaluate(e=>e.offsetWidth),h=await notch.boundingBox();
   const x=h.x+h.width/2,y=h.y+h.height/2,span=compact.h-compact.lip-52;
   const client=await page.context().newCDPSession(page);
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   const values=[];
   for(const fraction of [.15,.30,.45,.23]){
    const distance=Math.round(span*fraction);
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+distance}]});await page.waitForTimeout(40);
    const f=await read(),progress=1-distance/span;values.push(f.w);
    near(f.w,railBox.width+(compact.w-railBox.width)*progress,1.3);
    near(f.lip,4*progress,.18);near(f.radius,26-2*progress,.1);near(f.cx,width/2);
    assert.equal(f.clip,'none');assert.equal(await body.evaluate(e=>e.offsetWidth),readingWidth);
    assert.deepEqual(await rail.boundingBox(),railBox);assert.deepEqual(await button.locator('svg').boundingBox(),iconBox);
   }
   assert.ok(values[0]>values[1]&&values[1]>values[2]&&values[3]>values[2],'slow pull narrows and reverse widens');
   await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await client.detach();await page.waitForTimeout(450);
   if(await button.getAttribute('aria-expanded')==='true') await button.tap();
   await page.waitForTimeout(450);near((await read()).w,railBox.width);near((await read()).h,52);
   assert.equal(await button.innerText(),label);assert.equal(await button.getAttribute('aria-expanded'),'false');
   assert.deepEqual(await rail.boundingBox(),railBox);
   console.log('PASS pull drawer',width,height,path,'real grow/lip, continuously reversible physical width, fixed reading rail');
  }
  assert.deepEqual(errors,[]);await page.close();
 }
} finally {await browser.close();}
